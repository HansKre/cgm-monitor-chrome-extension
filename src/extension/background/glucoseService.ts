import {
  ChromeStorage,
  MEASUREMENT_STALE_THRESHOLD_MS,
} from "../utils/storage";
import { IconGenerator } from "../utils/iconGenerator";
import { LibreApiError } from "../utils/libreApiResilience";
import { getMgDl } from "../utils/glucoseValue";
import { getMeasurementTimestampMs } from "../utils/timestampUtils";
import { toErrorMessage } from "../utils/errors";
import {
  calculateDelta,
  getLatestReading,
  resolveTrendArrow,
} from "../utils/trendUtils";
import {
  LibreHttpError,
  LibreViewAPI,
  resetApiBaseUrl,
} from "./api/libreClient";
import { mergeMeasurement } from "./mergeMeasurement";
import {
  isUpdateAlarmScheduled,
  scheduleAfterRateLimit,
  scheduleNextUpdate,
  scheduleRetry,
  startWatchdog,
  stopAllAlarms,
} from "./scheduler";
import type { GlucoseData } from "../../types";

const MIN_UPDATE_INTERVAL_MS = 55_000;
const FAILURES_BEFORE_AUTH_RESET = 2;

const STATUS_HINTS: Record<number, string> = {
  401: "401 Unauthorized: credentials may be incorrect.",
  403: "403 Forbidden: token may be invalid or expired; will re-authenticate.",
  429: "429 Too Many Requests: rate limit exceeded; will retry later.",
};

const logUpdateFailure = (error: unknown): void => {
  console.error(`❌ Failed to update glucose data: ${toErrorMessage(error)}`);
  if (error instanceof LibreHttpError && error.status !== undefined) {
    const hint =
      STATUS_HINTS[error.status] ??
      (error.status >= 500 ? "Server error: will retry later." : undefined);
    if (hint) {
      console.error(`  ⚠️ ${hint}`);
    }
  }
};

const hasCredentials = async (): Promise<boolean> => {
  const credentials = await ChromeStorage.getCredentials();
  return Boolean(credentials.email && credentials.password);
};

const setActionTitle = (title: string): void => {
  chrome.action?.setTitle?.({ title });
};

/** Re-renders the browser icon from stored data. Returns false when nothing is stored. */
const refreshIconFromStorage = async (
  forceStale: boolean,
): Promise<boolean> => {
  const existing = await ChromeStorage.getGlucoseData();
  if (existing.value === undefined) {
    return false;
  }
  const history = existing.data || [];
  const latest = getLatestReading(history);
  await IconGenerator.updateBrowserIcon(
    existing.value,
    forceStale || existing.isStale,
    resolveTrendArrow(latest, history),
    calculateDelta(latest, history),
  );
  return true;
};

const storeAndShowReadings = async (
  readings: GlucoseData[],
): Promise<number> => {
  const latest = getLatestReading(readings);
  if (!latest) {
    throw new LibreApiError(
      "noMeasurementData",
      "No usable glucose reading found in response.",
    );
  }
  const latestValue = getMgDl(latest);
  const latestTimestampMs = getMeasurementTimestampMs(latest);
  const isMeasurementStale =
    Number.isFinite(latestTimestampMs) &&
    Date.now() - latestTimestampMs > MEASUREMENT_STALE_THRESHOLD_MS;

  await ChromeStorage.setGlucoseData(latestValue, readings);
  await IconGenerator.updateBrowserIcon(
    latestValue,
    isMeasurementStale,
    resolveTrendArrow(latest, readings),
    calculateDelta(latest, readings),
  );
  console.log(
    `✓ Updated glucose value: ${latestValue} mg/dL${isMeasurementStale ? " [measurement stale]" : ""}`,
  );
  return latestTimestampMs;
};

export class GlucoseService {
  private api = new LibreViewAPI();
  private initializing: Promise<void> | null = null;

  /** Idempotent while running: concurrent calls share one in-flight initialization. */
  initialize(): Promise<void> {
    if (!this.initializing) {
      this.initializing = this.runInitialize().finally(() => {
        this.initializing = null;
      });
    }
    return this.initializing;
  }

  private async runInitialize(): Promise<void> {
    console.log("CGM Extension Background Service Starting...");
    if (!(await hasCredentials())) {
      console.log("No credentials found, waiting for user configuration...");
      setActionTitle("CGM Glucose Monitor - Setup Required");
      return;
    }
    await refreshIconFromStorage(false);
    await startWatchdog();
    await this.updateGlucoseData();
  }

  async updateGlucoseData(bypassRateLimit: boolean = false): Promise<void> {
    const state = await ChromeStorage.getSchedulerState();
    const now = Date.now();
    const elapsedMs = now - state.lastUpdateTime;

    if (
      !bypassRateLimit &&
      state.lastUpdateTime > 0 &&
      elapsedMs < MIN_UPDATE_INTERVAL_MS
    ) {
      const remainingMs = MIN_UPDATE_INTERVAL_MS - elapsedMs;
      console.log(
        `⏸️ Rate limiting: rescheduling in ${Math.round(remainingMs / 1000)}s`,
      );
      await scheduleAfterRateLimit(remainingMs);
      return;
    }

    if (!(await hasCredentials())) {
      console.log("⚠️ No credentials available, skipping glucose data update");
      return;
    }

    try {
      console.log("🔄 Updating glucose data...");
      const result = await this.api.fetchGlucoseData();
      const readings = mergeMeasurement(result.data, result.currentMeasurement);
      const latestTimestampMs = await storeAndShowReadings(readings);
      await ChromeStorage.setSchedulerState({
        consecutiveFailures: 0,
        lastUpdateTime: now,
      });
      await scheduleNextUpdate(latestTimestampMs);
    } catch (error) {
      await this.handleUpdateFailure(error, state.consecutiveFailures + 1);
    }
  }

  private async handleUpdateFailure(
    error: unknown,
    consecutiveFailures: number,
  ): Promise<void> {
    logUpdateFailure(error);
    const errorMessage = toErrorMessage(error);

    await ChromeStorage.setSchedulerState({
      ...(await ChromeStorage.getSchedulerState()),
      consecutiveFailures,
    });

    // Repeated failures: drop the cached session so the next attempt logs in fresh
    if (consecutiveFailures >= FAILURES_BEFORE_AUTH_RESET) {
      this.api.resetAuth();
    }

    await ChromeStorage.setError(errorMessage);
    if (!(await refreshIconFromStorage(true))) {
      console.log("  ⚠️ No cached glucose data available");
    }
    await scheduleRetry(consecutiveFailures);
    setActionTitle(`CGM Glucose Monitor - Error: ${errorMessage}`);
  }

  async handleWatchdog(): Promise<void> {
    if (!(await hasCredentials())) {
      return;
    }
    const existing = await ChromeStorage.getGlucoseData();
    const primaryAlarmExists = await isUpdateAlarmScheduled();

    if (existing.isStale || !primaryAlarmExists) {
      console.log(
        `🐕 Watchdog self-heal (isStale=${existing.isStale}, primaryAlarmExists=${primaryAlarmExists})`,
      );
      await this.updateGlucoseData(false);
    }
  }

  /** Validates credentials against the server, then stores them and reuses the session. */
  async saveCredentials(email: string, password: string): Promise<void> {
    const api = new LibreViewAPI();
    await api.authenticateWith(email, password);
    await ChromeStorage.setCredentials({ email, password });
    await ChromeStorage.clearSchedulerState();
    this.api = api;
    await startWatchdog();
    await this.updateGlucoseData(true);
  }

  /** Removes credentials and every piece of stored health data, and resets the icon. */
  async deleteCredentials(): Promise<void> {
    await stopAllAlarms();
    await ChromeStorage.clearAccountData();
    resetApiBaseUrl();
    this.api = new LibreViewAPI();
    await IconGenerator.resetIcon();
  }

  async getCredentialStatus(): Promise<{
    hasCredentials: boolean;
    email: string;
  }> {
    const credentials = await ChromeStorage.getCredentials();
    return {
      hasCredentials: Boolean(credentials.email && credentials.password),
      email: credentials.email ?? "",
    };
  }
}
