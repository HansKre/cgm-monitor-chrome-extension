import type { GlucoseData, Theme } from "../../types";
import { isRecord } from "./guards";
import { getMeasurementTimestampMs } from "./timestampUtils";
import { getLatestReading } from "./trendUtils";

export type StoredCredentials = {
  email?: string;
  password?: string;
};

export type StoredData = {
  lastGlucoseValue?: number;
  lastUpdate?: number;
  glucoseData?: GlucoseData[];
  theme?: Theme;
  riseBaselineRatePer10Min?: number;
  fallBaselineRatePer10Min?: number;
  riseDeviationThresholdPercent?: number;
  lastError?: string;
  lastErrorTime?: number;
  apiMinimumVersion?: string;
  apiBaseUrl?: string;
};

export type SchedulerState = {
  consecutiveFailures: number;
  lastUpdateTime: number;
};

export type StoredGlucoseSnapshot = {
  value?: number;
  data?: GlucoseData[];
  lastUpdate?: number;
  lastError?: string;
  lastErrorTime?: number;
  isStale: boolean;
};

const STALE_THRESHOLD_MS = 6 * 60 * 1000; // 6 minutes (sensor uploads every ~5 minutes)
export const MEASUREMENT_STALE_THRESHOLD_MS = 20 * 60 * 1000; // 20 minutes based on actual measurement time
const MAX_STORED_READINGS = 200; // ~16 hours at 5-minute intervals

const HEALTH_DATA_KEYS: (keyof StoredData)[] = [
  "lastGlucoseValue",
  "glucoseData",
  "lastUpdate",
  "lastError",
  "lastErrorTime",
];

const ACCOUNT_KEYS: (keyof StoredData)[] = ["apiBaseUrl", "apiMinimumVersion"];

const SCHEDULER_STATE_KEY = "schedulerState";

const isString = (value: unknown): value is string => typeof value === "string";
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isTheme = (value: unknown): value is Theme =>
  value === "light" || value === "dark" || value === "system";
const isGlucoseDataArray = (value: unknown): value is GlucoseData[] =>
  Array.isArray(value) && value.every(isRecord);

const STORED_DATA_VALIDATORS: Record<
  keyof StoredData,
  (v: unknown) => boolean
> = {
  lastGlucoseValue: isFiniteNumber,
  lastUpdate: isFiniteNumber,
  glucoseData: isGlucoseDataArray,
  theme: isTheme,
  riseBaselineRatePer10Min: (v) => isFiniteNumber(v) && v >= 4 && v <= 25,
  fallBaselineRatePer10Min: (v) => isFiniteNumber(v) && v >= 4 && v <= 25,
  riseDeviationThresholdPercent: (v) => isFiniteNumber(v) && v >= 5 && v <= 100,
  lastError: isString,
  lastErrorTime: isFiniteNumber,
  apiMinimumVersion: isString,
  apiBaseUrl: isString,
};

const isStoredCredentials = (value: unknown): value is StoredCredentials =>
  isRecord(value) &&
  (value.email === undefined || isString(value.email)) &&
  (value.password === undefined || isString(value.password));

const isSchedulerState = (value: unknown): value is SchedulerState =>
  isRecord(value) &&
  isFiniteNumber(value.consecutiveFailures) &&
  isFiniteNumber(value.lastUpdateTime);

const rejectOnLastError = (
  resolve: () => void,
  reject: (error: Error) => void,
  label: string,
) => {
  if (chrome.runtime.lastError) {
    console.error(`${label}:`, chrome.runtime.lastError);
    reject(new Error(chrome.runtime.lastError.message));
  } else {
    resolve();
  }
};

/**
 * Wrapper around chrome.storage.
 * - Glucose data, errors, API settings and theme: `chrome.storage.local` (this browser only).
 * - Credentials: `chrome.storage.sync` (unencrypted; synced to the user's Google account via Chrome Sync).
 * - Scheduler state: `chrome.storage.session` (survives service-worker restarts, cleared on browser exit).
 */
export class ChromeStorage {
  static async get<T extends keyof StoredData>(
    keys: T[],
  ): Promise<Pick<StoredData, T>> {
    const result: Record<string, unknown> =
      await chrome.storage.local.get(keys);
    const validated: Partial<Record<keyof StoredData, unknown>> = {};
    for (const key of keys) {
      const value = result[key];
      if (value !== undefined && STORED_DATA_VALIDATORS[key](value)) {
        validated[key] = value;
      }
    }
    // Every value was checked by STORED_DATA_VALIDATORS above
    return validated as Pick<StoredData, T>;
  }

  static async set(data: Partial<StoredData>): Promise<void> {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(data, () =>
        rejectOnLastError(resolve, reject, "Storage error"),
      );
    });
  }

  static async remove(keys: (keyof StoredData)[]): Promise<void> {
    return new Promise((resolve, reject) => {
      chrome.storage.local.remove(keys, () =>
        rejectOnLastError(resolve, reject, "Storage remove error"),
      );
    });
  }

  static async getCredentials(): Promise<StoredCredentials> {
    const result: Record<string, unknown> = await chrome.storage.sync.get([
      "credentials",
    ]);
    return isStoredCredentials(result.credentials) ? result.credentials : {};
  }

  static async setCredentials(credentials: StoredCredentials): Promise<void> {
    return new Promise((resolve, reject) => {
      chrome.storage.sync.set({ credentials }, () =>
        rejectOnLastError(resolve, reject, "Credential storage error"),
      );
    });
  }

  static async removeCredentials(): Promise<void> {
    return new Promise((resolve, reject) => {
      chrome.storage.sync.remove(["credentials"], () =>
        rejectOnLastError(resolve, reject, "Credential remove error"),
      );
    });
  }

  static async getGlucoseData(): Promise<StoredGlucoseSnapshot> {
    const result = await this.get([
      "lastGlucoseValue",
      "glucoseData",
      "lastUpdate",
      "lastError",
      "lastErrorTime",
    ]);
    const now = Date.now();
    const fetchIsStale =
      !result.lastUpdate || now - result.lastUpdate > STALE_THRESHOLD_MS;
    const latestReading = getLatestReading(result.glucoseData || []);
    const latestMeasurementMs = latestReading
      ? getMeasurementTimestampMs(latestReading)
      : Number.NaN;
    const measurementIsStale =
      Number.isFinite(latestMeasurementMs) &&
      now - latestMeasurementMs > MEASUREMENT_STALE_THRESHOLD_MS;
    const isStale = fetchIsStale || measurementIsStale;

    return {
      value: result.lastGlucoseValue,
      data: result.glucoseData,
      lastUpdate: result.lastUpdate,
      lastError: result.lastError,
      lastErrorTime: result.lastErrorTime,
      isStale,
    };
  }

  static async setGlucoseData(
    value: number,
    data: GlucoseData[],
  ): Promise<void> {
    await this.set({
      lastGlucoseValue: value,
      glucoseData: data.slice(-MAX_STORED_READINGS),
      lastUpdate: Date.now(),
    });
    // `undefined` values are dropped by set(), so errors must be removed explicitly
    await this.remove(["lastError", "lastErrorTime"]);
  }

  static async setError(errorMessage: string): Promise<void> {
    await this.set({
      lastError: errorMessage,
      lastErrorTime: Date.now(),
    });
  }

  static async clearHealthData(): Promise<void> {
    await this.remove(HEALTH_DATA_KEYS);
  }

  /** Removes credentials, API settings and all stored health data. */
  static async clearAccountData(): Promise<void> {
    await this.removeCredentials();
    await this.remove([...HEALTH_DATA_KEYS, ...ACCOUNT_KEYS]);
    await this.clearSchedulerState();
  }

  static async getApiMinimumVersion(): Promise<string | undefined> {
    const result = await this.get(["apiMinimumVersion"]);
    return result.apiMinimumVersion;
  }

  static async setApiMinimumVersion(version: string): Promise<void> {
    await this.set({ apiMinimumVersion: version });
  }

  static async getApiBaseUrl(): Promise<string | undefined> {
    const result = await this.get(["apiBaseUrl"]);
    return result.apiBaseUrl;
  }

  static async setApiBaseUrl(url: string): Promise<void> {
    await this.set({ apiBaseUrl: url });
  }

  static async clearApiBaseUrl(): Promise<void> {
    await this.remove(["apiBaseUrl"]);
  }

  static async getSchedulerState(): Promise<SchedulerState> {
    const result: Record<string, unknown> = await chrome.storage.session.get([
      SCHEDULER_STATE_KEY,
    ]);
    const state = result[SCHEDULER_STATE_KEY];
    return isSchedulerState(state)
      ? state
      : { consecutiveFailures: 0, lastUpdateTime: 0 };
  }

  static async setSchedulerState(state: SchedulerState): Promise<void> {
    await chrome.storage.session.set({ [SCHEDULER_STATE_KEY]: state });
  }

  static async clearSchedulerState(): Promise<void> {
    await chrome.storage.session.remove([SCHEDULER_STATE_KEY]);
  }
}
