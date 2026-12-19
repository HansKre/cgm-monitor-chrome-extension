import axios from "axios";
import {
  ChromeStorage,
  MEASUREMENT_STALE_THRESHOLD_MS,
} from "../utils/storage";
import { IconGenerator } from "../utils/iconGenerator";
import {
  buildNoMeasurementDetail,
  inspectApiStatusEnvelope,
  LibreApiError,
} from "../utils/libreApiResilience";
import { getMeasurementTimestampMs } from "../utils/timestampUtils";
import {
  calculateDelta,
  getLatestReading,
  resolveTrendArrow,
} from "../utils/trendUtils";
import type {
  GlucoseData,
  ApiResponse,
  ConnectionItem,
  LoginResponse,
  ConnectionsResponse,
  GraphResponse,
} from "../../types";

// Type for API error response with minimum version requirement
type ApiMinimumVersionError = {
  status: number;
  data: {
    minimumVersion: string;
  };
};

// API Configuration
const buildApiUrl = (region?: string): string => {
  return region
    ? `https://api-${region}.libreview.io`
    : "https://api.libreview.io";
};

let API_BASE_URL = buildApiUrl();
const DEFAULT_API_VERSION = "4.16.0";
const REQUEST_TIMEOUT_MS = 15_000;

const getApiHost = (): string => {
  try {
    return new URL(API_BASE_URL).host;
  } catch {
    return API_BASE_URL;
  }
};

// Configure axios instance with base URL and timeout (headers set dynamically per request)
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
});

const ensureBaseUrlLoaded = async (): Promise<void> => {
  const storedBaseUrl = await ChromeStorage.getApiBaseUrl();
  if (storedBaseUrl && storedBaseUrl !== API_BASE_URL) {
    API_BASE_URL = storedBaseUrl;
    apiClient.defaults.baseURL = storedBaseUrl;
  }
};

const persistRedirectRegion = async (region: string): Promise<string> => {
  const newApiUrl = buildApiUrl(region);
  API_BASE_URL = newApiUrl;
  apiClient.defaults.baseURL = newApiUrl;
  await ChromeStorage.setApiBaseUrl(newApiUrl);
  return newApiUrl;
};

const throwIfStatusError = (payload: unknown): { redirectRegion?: string } => {
  const result = inspectApiStatusEnvelope(payload);
  switch (result.kind) {
    case "redirect":
      return { redirectRegion: result.region };
    case "termsRequired":
      throw new LibreApiError(
        "termsAcceptanceRequired",
        `LibreLinkUp requires accepting updated terms (${result.stepType || "ToU"}). Open the official LibreLinkUp app and log in.`,
        4,
      );
    case "apiError":
      throw new LibreApiError(
        "apiError",
        `LibreLinkUp API error (status ${result.status}): ${result.message || "Unknown error"}`,
        result.status,
      );
    case "ok":
      return {};
  }
};

// Dynamic headers that use persisted minimum version if available
const getHeaders = async (): Promise<Record<string, string>> => {
  const storedVersion = await ChromeStorage.getApiMinimumVersion();
  const version = storedVersion || DEFAULT_API_VERSION;

  return {
    "accept-encoding": "gzip",
    "cache-control": "no-cache",
    connection: "Keep-Alive",
    "content-type": "application/json",
    product: "llu.android",
    version,
  };
};

// Helper function to update axios default headers with stored version
const updateAxiosHeaders = async (): Promise<void> => {
  const headers = await getHeaders();
  // Update axios instance defaults with dynamic headers
  apiClient.defaults.headers.common = {
    ...apiClient.defaults.headers.common,
    ...headers,
  };
};

// Helper function to detect and handle minimum version errors
const handleMinimumVersionError = async (error: unknown): Promise<boolean> => {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data as
      ApiMinimumVersionError | undefined;
    const minimumVersion = responseData?.data?.minimumVersion;
    const status = error.response?.status;

    // Check if this is a 403 error with minimum version requirement
    if (status === 403 && minimumVersion) {
      console.log(
        `🔄 API requires minimum version ${minimumVersion}. Updating stored version...`,
      );
      await ChromeStorage.setApiMinimumVersion(minimumVersion);
      // Update axios headers with new version
      await updateAxiosHeaders();
      return true; // Indicates version was updated
    }
  }
  return false; // No version update needed
};

class LibreViewAPI {
  private auth: ApiResponse | null = null;
  private lastConnectionReading: GlucoseData | undefined = undefined;

  private async performLogin(
    email: string,
    password: string,
    isRetryAfterVersionUpdate: boolean = false,
    isRetryAfterRedirect: boolean = false,
  ): Promise<{ jwtToken: string; accountId: string }> {
    await ensureBaseUrlLoaded();
    await updateAxiosHeaders();

    let loginResponse: LoginResponse;
    try {
      const response = await apiClient.post<LoginResponse>("/llu/auth/login", {
        email,
        password,
      });
      loginResponse = response.data;
    } catch (error) {
      const versionUpdated = await handleMinimumVersionError(error);
      if (versionUpdated && !isRetryAfterVersionUpdate) {
        console.log("🔄 Retrying authentication with updated API version...");
        return this.performLogin(email, password, true, isRetryAfterRedirect);
      }
      if (axios.isAxiosError(error)) {
        const responseData = error.response?.data as LoginResponse | undefined;
        const serverMessage = responseData?.error?.message;
        throw new Error(
          serverMessage ||
            `HTTP ${error.response?.status || "N/A"}: ${error.message}`,
        );
      }
      throw error;
    }

    const { redirectRegion } = throwIfStatusError(loginResponse);
    if (redirectRegion && !isRetryAfterRedirect) {
      const newApiUrl = await persistRedirectRegion(redirectRegion);
      console.log(
        `Login redirect detected for region: ${redirectRegion}, adjusting API URL to: ${newApiUrl}`,
      );
      return this.performLogin(
        email,
        password,
        isRetryAfterVersionUpdate,
        true,
      );
    }

    const jwtToken = loginResponse?.data?.authTicket?.token;
    const accountId = loginResponse?.data?.user?.id;

    if (!jwtToken) {
      throw new Error(loginResponse?.error?.message || "Authentication failed");
    }
    if (!accountId) throw new Error("Account ID not found");

    return { jwtToken, accountId };
  }

  async validateCredentials(email: string, password: string): Promise<void> {
    await this.performLogin(email, password);
  }

  private async fetchConnectionDetails(
    jwtToken: string,
    accountIdHash: string,
    isRetryAfterVersionUpdate: boolean = false,
    isRetryAfterRedirect: boolean = false,
  ): Promise<{ patientId: string; latestReading?: GlucoseData }> {
    await ensureBaseUrlLoaded();
    await updateAxiosHeaders();

    let connectionsPayload: ConnectionsResponse;
    try {
      const response = await apiClient.get<ConnectionsResponse>(
        "/llu/connections",
        {
          headers: {
            authorization: `Bearer ${jwtToken}`,
            "account-id": accountIdHash,
          },
        },
      );
      connectionsPayload = response.data;
    } catch (error) {
      const versionUpdated = await handleMinimumVersionError(error);
      if (versionUpdated && !isRetryAfterVersionUpdate) {
        console.log(
          "🔄 Retrying connections request with updated API version...",
        );
        return this.fetchConnectionDetails(
          jwtToken,
          accountIdHash,
          true,
          isRetryAfterRedirect,
        );
      }
      throw error;
    }

    const { redirectRegion } = throwIfStatusError(connectionsPayload);
    if (redirectRegion && !isRetryAfterRedirect) {
      const newApiUrl = await persistRedirectRegion(redirectRegion);
      console.log(
        `Connections redirect detected for region: ${redirectRegion}, adjusting API URL to: ${newApiUrl}`,
      );
      return this.fetchConnectionDetails(
        jwtToken,
        accountIdHash,
        isRetryAfterVersionUpdate,
        true,
      );
    }

    const connectionsList: ConnectionItem[] = Array.isArray(
      connectionsPayload?.data,
    )
      ? connectionsPayload.data
      : [];
    const firstConnection = connectionsList.find(
      (item) => typeof item.patientId === "string" && item.patientId.length > 0,
    );
    const patientId = firstConnection?.patientId;
    if (!patientId) throw new Error("No patient ID found");

    const latestReading =
      firstConnection.glucoseMeasurement ?? firstConnection.glucoseItem;
    return { patientId, latestReading };
  }

  async authenticate(): Promise<ApiResponse> {
    const credentials = await ChromeStorage.getCredentials();

    if (!credentials.email || !credentials.password) {
      throw new Error(
        "No credentials stored. Please configure in extension popup.",
      );
    }

    const { jwtToken, accountId } = await this.performLogin(
      credentials.email,
      credentials.password,
    );

    const accountIdHash = await this.sha256(accountId);
    const { patientId, latestReading } = await this.fetchConnectionDetails(
      jwtToken,
      accountIdHash,
    );

    this.lastConnectionReading = latestReading;
    this.auth = { jwtToken, accountIdHash, patientId };
    return this.auth;
  }

  private async sha256(message: string): Promise<string> {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  async fetchGlucoseData(
    isRetryAfterVersionUpdate: boolean = false,
    isRetryAfterRedirect: boolean = false,
    isRetryAfterReauth: boolean = false,
  ): Promise<{
    data: GlucoseData[];
    currentMeasurementValue?: number;
    currentMeasurement?: GlucoseData;
  }> {
    await ensureBaseUrlLoaded();
    await updateAxiosHeaders();

    if (!this.auth) {
      await this.authenticate();
    }

    if (!this.auth) {
      throw new Error("Authentication required");
    }

    let graphResponse: GraphResponse;

    try {
      const response = await apiClient.get<GraphResponse>(
        `/llu/connections/${this.auth.patientId}/graph`,
        {
          headers: {
            authorization: `Bearer ${this.auth.jwtToken}`,
            "account-id": this.auth.accountIdHash,
          },
        },
      );

      graphResponse = response.data;
    } catch (error) {
      // Check for minimum version error and update if needed
      const versionUpdated = await handleMinimumVersionError(error);
      if (versionUpdated && !isRetryAfterVersionUpdate) {
        console.log("🔄 Retrying request with updated API version...");
        return this.fetchGlucoseData(
          true,
          isRetryAfterRedirect,
          isRetryAfterReauth,
        );
      }

      // Try to re-authenticate once on failure (both 401 Unauthorized and 403 Forbidden)
      if (
        axios.isAxiosError(error) &&
        (error.response?.status === 401 || error.response?.status === 403) &&
        !isRetryAfterReauth
      ) {
        console.log(
          `🔑 HTTP ${error.response.status} (${error.response.statusText || "Auth failure"}) - Attempting re-authentication...`,
        );
        this.auth = null;
        await this.authenticate();
        return this.fetchGlucoseData(false, false, true);
      }

      // Enhanced error message with more context
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const statusText = error.response?.statusText;
        const url = error.config?.url;
        throw new Error(
          `Failed to fetch glucose data: HTTP ${status || "N/A"} ${statusText || error.message} (${url || "unknown endpoint"})`,
        );
      }

      throw new Error(
        `Failed to fetch glucose data: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }

    // Check API status envelope (redirect / status: 4 ToU / non-zero API status)
    try {
      const { redirectRegion } = throwIfStatusError(graphResponse);
      if (redirectRegion && !isRetryAfterRedirect) {
        const newApiUrl = await persistRedirectRegion(redirectRegion);
        console.log(
          `Graph redirect detected for region: ${redirectRegion}, adjusting API URL to: ${newApiUrl}`,
        );
        return this.fetchGlucoseData(
          isRetryAfterVersionUpdate,
          true,
          isRetryAfterReauth,
        );
      }
    } catch (error) {
      if (error instanceof LibreApiError) {
        if (error.code === "termsAcceptanceRequired") {
          throw error;
        }
        if (error.code === "apiError" && !isRetryAfterReauth) {
          console.log(
            `⚠️ ${error.message} - Attempting silent re-authentication...`,
          );
          this.auth = null;
          await this.authenticate();
          return this.fetchGlucoseData(false, false, true);
        }
      }
      throw error;
    }

    const currentMeasurement =
      graphResponse?.data?.connection?.glucoseMeasurement ??
      graphResponse?.data?.connection?.glucoseItem;
    const graphData = graphResponse?.data?.graphData || [];

    if (!currentMeasurement && graphData.length === 0) {
      const detail = buildNoMeasurementDetail(getApiHost(), graphResponse);
      if (!isRetryAfterReauth) {
        console.log(
          `⚠️ Empty /graph response (${detail}) - Attempting silent re-authentication...`,
        );
        this.auth = null;
        await this.authenticate();
        return this.fetchGlucoseData(false, false, true);
      }

      if (this.lastConnectionReading) {
        console.log(
          `⚠️ /graph remained empty (${detail}) - Using /llu/connections fallback value=${this.lastConnectionReading.Value}`,
        );
        return {
          data: [this.lastConnectionReading],
          currentMeasurementValue: this.lastConnectionReading.Value,
          currentMeasurement: this.lastConnectionReading,
        };
      }

      throw new LibreApiError(
        "noMeasurementData",
        `No recent glucose measurement available (${detail}).`,
      );
    }

    const currentMeasurementValue = currentMeasurement?.Value;

    return {
      data: graphData,
      currentMeasurementValue,
      currentMeasurement,
    };
  }

  resetAuth(): void {
    console.log("🔄 Resetting LibreViewAPI auth cache...");
    this.auth = null;
    this.lastConnectionReading = undefined;
  }
}

class BackgroundService {
  private api = new LibreViewAPI();
  private lastUpdateTime = 0;
  private consecutiveFailures = 0;
  private readonly MIN_UPDATE_INTERVAL_MS = 55000; // Minimum 55 seconds between updates
  private readonly DATA_UPDATE_INTERVAL_MS = 5 * 60 * 1000; // CGM cloud sync updates every 5 minutes
  private readonly BACKOFF_DELAYS_MS = [30000, 60000, 120000, 300000]; // 30s, 1m, 2m, 5m
  readonly ALARM_NAME = "glucoseUpdate";
  readonly WATCHDOG_ALARM_NAME = "glucoseWatchdog";

  async initialize() {
    console.log("CGM Extension Background Service Starting...");

    // Check if credentials exist before starting updates
    const credentials = await ChromeStorage.getCredentials();
    if (credentials.email && credentials.password) {
      console.log("Credentials found, starting periodic updates...");

      // Check if we have existing glucose data to display immediately
      const existingData = await ChromeStorage.getGlucoseData();
      if (existingData.value) {
        const existingLatest = getLatestReading(existingData.data || []);
        const existingTrend = resolveTrendArrow(
          existingLatest,
          existingData.data || [],
        );
        const existingDelta = calculateDelta(
          existingLatest,
          existingData.data || [],
        );
        console.log(
          `Found existing glucose data: ${existingData.value} mg/dL${existingData.isStale ? " (stale)" : ""}`,
        );
        await IconGenerator.updateBrowserIcon(
          existingData.value,
          existingData.isStale,
          existingTrend,
          existingDelta,
        );
      }

      // Start periodic updates and persistent watchdog
      this.startPeriodicUpdates();
      // Initial update (respecting rate limiting)
      await this.updateGlucoseData();
    } else {
      console.log("No credentials found, waiting for user configuration...");
      // Set initial title to indicate setup needed
      if (chrome.action && chrome.action.setTitle) {
        chrome.action.setTitle({
          title: "CGM Glucose Monitor - Setup Required",
        });
      }
    }
  }

  private startPeriodicUpdates() {
    // Clear any existing primary alarm
    chrome.alarms.clear(this.ALARM_NAME);

    // Create a persistent recurring watchdog alarm (every 2 minutes)
    // In Manifest V3, periodInMinutes alarms survive service worker shutdowns
    chrome.alarms.create(this.WATCHDOG_ALARM_NAME, {
      periodInMinutes: 2,
    });

    console.log("Periodic updates and watchdog alarm (every 2m) initiated");
  }

  private scheduleRetry() {
    this.consecutiveFailures++;
    const delayIndex = Math.min(
      this.consecutiveFailures - 1,
      this.BACKOFF_DELAYS_MS.length - 1,
    );
    const delayMs = this.BACKOFF_DELAYS_MS[delayIndex];
    const delayMinutes = delayMs / 60000;

    chrome.alarms.clear(this.ALARM_NAME);
    chrome.alarms.create(this.ALARM_NAME, {
      delayInMinutes: delayMinutes,
    });

    console.log(
      `⚠️ Failure #${this.consecutiveFailures}. Scheduled retry in ${Math.round(delayMs / 1000)}s (${delayMinutes.toFixed(2)} min)`,
    );
  }

  private scheduleNextUpdate(lastDataTimestampMs?: number) {
    if (
      lastDataTimestampMs !== undefined &&
      Number.isFinite(lastDataTimestampMs)
    ) {
      const lastUpdate = new Date(lastDataTimestampMs);
      const now = new Date();

      // Calculate when the next data point should be available (5 minutes after last timestamp)
      const nextDataAvailable = new Date(
        lastDataTimestampMs + this.DATA_UPDATE_INTERVAL_MS,
      );

      // Add a small buffer (10 seconds) to ensure data is available
      const nextFetchTime = new Date(nextDataAvailable.getTime() + 10000);

      // Calculate delay in minutes
      let delayMs = nextFetchTime.getTime() - now.getTime();

      // If the calculated time is in the past or very soon, fetch in 1 minute
      if (delayMs < 60000) {
        delayMs = 60000;
      }

      const delayMinutes = delayMs / 60000;

      // Clear any existing alarm and create new one
      chrome.alarms.clear(this.ALARM_NAME);
      chrome.alarms.create(this.ALARM_NAME, {
        delayInMinutes: delayMinutes,
      });

      console.log(
        `📅 Next glucose update scheduled in ${delayMinutes.toFixed(1)} minutes at ${nextFetchTime.toLocaleTimeString()} (last data: ${lastUpdate.toLocaleTimeString()})`,
      );
      return;
    }

    // Default fallback if no timestamp or invalid date
    chrome.alarms.clear(this.ALARM_NAME);
    chrome.alarms.create(this.ALARM_NAME, {
      delayInMinutes: 1,
    });
    console.log("📅 Scheduled fallback update in 1 minute");
  }

  async updateGlucoseData(bypassRateLimit: boolean = false) {
    try {
      // Rate limiting: Check if enough time has passed since last update
      const now = Date.now();
      const timeSinceLastUpdate = now - this.lastUpdateTime;

      if (
        !bypassRateLimit &&
        this.lastUpdateTime > 0 &&
        timeSinceLastUpdate < this.MIN_UPDATE_INTERVAL_MS
      ) {
        const remainingMs = this.MIN_UPDATE_INTERVAL_MS - timeSinceLastUpdate;
        console.log(
          `⏸️ Rate limiting: Only ${Math.round(
            timeSinceLastUpdate / 1000,
          )}s since last update, minimum ${
            this.MIN_UPDATE_INTERVAL_MS / 1000
          }s required. Rescheduling for remaining ${Math.round(remainingMs / 1000)}s...`,
        );
        // Reschedule alarm for remaining time instead of dropping it
        const delayMinutes = Math.max(remainingMs + 1000, 5000) / 60000;
        chrome.alarms.clear(this.ALARM_NAME);
        chrome.alarms.create(this.ALARM_NAME, {
          delayInMinutes: delayMinutes,
        });
        return;
      }

      // Double-check credentials before fetching
      const credentials = await ChromeStorage.getCredentials();
      if (!credentials.email || !credentials.password) {
        console.log(
          "⚠️ No credentials available, skipping glucose data update",
        );
        return;
      }

      const timeSinceLastUpdateDisplay =
        this.lastUpdateTime > 0
          ? `${Math.round(timeSinceLastUpdate / 1000)}s since last update`
          : "first update";

      console.log(
        `🔄 Updating glucose data... (${timeSinceLastUpdateDisplay})`,
      );

      const result = await this.api.fetchGlucoseData();

      if (result && (result.data.length > 0 || result.currentMeasurement)) {
        // Ensure graph data includes the current measurement if it's newer
        const processedData =
          result.data.length > 0
            ? [...result.data]
            : result.currentMeasurement
              ? [result.currentMeasurement]
              : [];

        processedData.sort(
          (left, right) =>
            getMeasurementTimestampMs(left) - getMeasurementTimestampMs(right),
        );

        if (result.currentMeasurement && processedData.length > 0) {
          const lastDataPoint = processedData[processedData.length - 1];
          const lastDataTimeMs = getMeasurementTimestampMs(lastDataPoint);
          const measurementTimeMs = getMeasurementTimestampMs(
            result.currentMeasurement,
          );

          if (
            Number.isFinite(lastDataTimeMs) &&
            Number.isFinite(measurementTimeMs)
          ) {
            const timeDifferenceMinutes =
              (measurementTimeMs - lastDataTimeMs) / (1000 * 60);

            if (timeDifferenceMinutes >= 1) {
              const newDataPoint: GlucoseData = {
                ...lastDataPoint,
                ...result.currentMeasurement,
              };
              processedData.push(newDataPoint);
              console.log(
                `📊 Added current measurement as new data point: ${result.currentMeasurement.Value} mg/dL at ${new Date(measurementTimeMs).toLocaleTimeString()}`,
              );
            } else if (
              timeDifferenceMinutes >= -1 &&
              lastDataPoint.Value !== result.currentMeasurement.Value
            ) {
              processedData[processedData.length - 1] = {
                ...lastDataPoint,
                ...result.currentMeasurement,
              };
              console.log(
                `📊 Updated last data point with current measurement timestamp: ${result.currentMeasurement.Value} mg/dL at ${new Date(measurementTimeMs).toLocaleTimeString()}`,
              );
            } else if (timeDifferenceMinutes < -1) {
              console.log(
                `📊 Ignored stale current measurement ${result.currentMeasurement.Value} mg/dL at ${new Date(measurementTimeMs).toLocaleTimeString()} because graph data is newer`,
              );
            }
          }
        }

        const latestDataPoint = getLatestReading(processedData);
        const latestValue =
          latestDataPoint?.Value ?? result.currentMeasurementValue;
        if (latestValue === undefined) {
          throw new LibreApiError(
            "noMeasurementData",
            "No usable glucose reading found in response.",
          );
        }

        const latestTimestampMs = latestDataPoint
          ? getMeasurementTimestampMs(latestDataPoint)
          : Number.NaN;
        const isMeasurementStale =
          Number.isFinite(latestTimestampMs) &&
          Date.now() - latestTimestampMs > MEASUREMENT_STALE_THRESHOLD_MS;
        const trendArrow = resolveTrendArrow(latestDataPoint, processedData);
        const delta = calculateDelta(latestDataPoint, processedData);

        // Store data
        await ChromeStorage.setGlucoseData(latestValue, processedData);

        // Update icon (marking stale if measurement itself is > 20 min old)
        await IconGenerator.updateBrowserIcon(
          latestValue,
          isMeasurementStale,
          trendArrow,
          delta,
        );

        // Update last fetch time and reset failures
        this.lastUpdateTime = now;
        this.consecutiveFailures = 0;

        console.log(
          `✓ Updated glucose value: ${latestValue} mg/dL at ${new Date().toLocaleTimeString()}${result.currentMeasurementValue ? " (from current measurement)" : " (from graph data)"}${isMeasurementStale ? " [measurement stale]" : ""}`,
        );

        // Schedule next update based on the latest data timestamp
        this.scheduleNextUpdate(latestTimestampMs);
      } else {
        console.log(
          "No glucose data received from API. Scheduling retry with backoff...",
        );
        await ChromeStorage.setError("No glucose data received from API.");
        this.scheduleRetry();
      }
    } catch (error) {
      // Enhanced error logging with detailed context
      let errorMessage = "Unknown error";
      let errorDetails = "";

      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const statusText = error.response?.statusText;
        const responseData = error.response?.data;
        const requestUrl = error.config?.url;
        const requestMethod = error.config?.method?.toUpperCase();

        errorMessage = `HTTP ${status || "N/A"}: ${statusText || error.message}`;
        errorDetails = `${requestMethod || "GET"} ${requestUrl || "unknown endpoint"}`;

        console.error(
          `❌ Failed to update glucose data:
  Error: ${errorMessage}
  Request: ${errorDetails}
  Response Data:`,
          responseData || "No response data",
        );

        // Log additional context for specific error codes
        if (status === 403) {
          console.error(
            "  ⚠️ 403 Forbidden: Authentication token may be invalid or expired. Will attempt re-authentication on next update.",
          );
        } else if (status === 401) {
          console.error(
            "  ⚠️ 401 Unauthorized: Credentials may be incorrect. Check email/password.",
          );
        } else if (status === 429) {
          console.error(
            "  ⚠️ 429 Too Many Requests: Rate limit exceeded. Will retry later.",
          );
        } else if (status === 500 || (status && status >= 500)) {
          console.error(
            "  ⚠️ Server Error: LibreView API is experiencing issues. Will retry later.",
          );
        }
      } else if (error instanceof Error) {
        errorMessage = error.message;
        console.error(
          `❌ Failed to update glucose data: ${errorMessage}`,
          error,
        );
      } else {
        errorMessage = String(error);
        console.error(`❌ Failed to update glucose data: ${errorMessage}`);
      }

      // If we experienced repeated failures, clear auth cache to force a fresh login on next attempt
      if (this.consecutiveFailures >= 2) {
        this.api.resetAuth();
      }

      // Store the error for display in popup
      const fullErrorMessage = errorDetails
        ? `${errorMessage} (${errorDetails})`
        : errorMessage;
      await ChromeStorage.setError(fullErrorMessage);

      // Check if we have existing glucose data to show with stale indicator
      const existingData = await ChromeStorage.getGlucoseData();
      if (existingData.value) {
        const cachedLatest = getLatestReading(existingData.data || []);
        const cachedTrend = resolveTrendArrow(
          cachedLatest,
          existingData.data || [],
        );
        const cachedDelta = calculateDelta(
          cachedLatest,
          existingData.data || [],
        );
        console.log(
          `ℹ️ Using cached glucose data: ${existingData.value} mg/dL (marked as stale)`,
        );

        // Update icon with stale indicator
        await IconGenerator.updateBrowserIcon(
          existingData.value,
          true,
          cachedTrend,
          cachedDelta,
        );
      } else {
        console.log("  ⚠️ No cached glucose data available");
      }

      // Schedule retry with exponential backoff
      this.scheduleRetry();

      // Update icon to show error state
      if (chrome.action && chrome.action.setTitle) {
        chrome.action.setTitle({
          title: `CGM Glucose Monitor - Error: ${errorMessage}`,
        });
      }
    }
  }

  async handleWatchdog() {
    console.log(
      "🐕 Watchdog heartbeat check at",
      new Date().toLocaleTimeString(),
    );
    const credentials = await ChromeStorage.getCredentials();
    if (!credentials.email || !credentials.password) {
      return;
    }

    const existingData = await ChromeStorage.getGlucoseData();
    const primaryAlarm = await chrome.alarms.get(this.ALARM_NAME);

    // If data is stale OR the primary alarm is missing completely, initiate self-healing
    if (existingData.isStale || !primaryAlarm) {
      console.log(
        `🐕 Watchdog detected need for self-healing (isStale=${existingData.isStale}, primaryAlarmExists=${!!primaryAlarm}). Triggering self-heal update...`,
      );
      if (this.consecutiveFailures >= 2) {
        this.api.resetAuth();
      }
      await this.updateGlucoseData(false);
    } else {
      console.log(
        "🐕 Watchdog check healthy: data is fresh and primary alarm is active",
      );
    }
  }

  async handleMessage(
    message: {
      type: string;
      credentials?: { email: string; password: string };
    },
    sendResponse: (response?: {
      success: boolean;
      data?: unknown;
      error?: string;
    }) => void,
  ) {
    switch (message.type) {
      case "GET_GLUCOSE_DATA":
        try {
          const data = await ChromeStorage.getGlucoseData();
          sendResponse({ success: true, data });
        } catch (error) {
          sendResponse({ success: false, error: (error as Error).message });
        }
        break;

      case "UPDATE_CREDENTIALS":
        try {
          if (!message.credentials) {
            throw new Error("No credentials provided");
          }
          // Validate credentials with the server before saving
          await this.api.validateCredentials(
            message.credentials.email,
            message.credentials.password,
          );
          await ChromeStorage.setCredentials(message.credentials);
          // Clear auth to force re-authentication with new credentials
          this.api = new LibreViewAPI();

          // Start periodic updates now that we have credentials
          this.startPeriodicUpdates();

          // Trigger immediate update
          await this.updateGlucoseData(true);
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({ success: false, error: (error as Error).message });
        }
        break;

      case "DELETE_CREDENTIALS":
        try {
          await ChromeStorage.setCredentials({});
          await ChromeStorage.clearApiBaseUrl();
          API_BASE_URL = buildApiUrl();
          apiClient.defaults.baseURL = API_BASE_URL;
          this.api = new LibreViewAPI();
          chrome.alarms.clear(this.ALARM_NAME);
          chrome.alarms.clear(this.WATCHDOG_ALARM_NAME);
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({ success: false, error: (error as Error).message });
        }
        break;

      case "FORCE_UPDATE":
        try {
          console.log("Force update requested from popup");
          await this.updateGlucoseData(true);
          const data = await ChromeStorage.getGlucoseData();
          sendResponse({ success: true, data });
        } catch (error) {
          sendResponse({ success: false, error: (error as Error).message });
        }
        break;

      default:
        sendResponse({ success: false, error: "Unknown message type" });
    }
  }
}

// Initialize background service
const backgroundService = new BackgroundService();

// Chrome extension event listeners
chrome.runtime.onInstalled.addListener(() => {
  backgroundService.initialize();
});

chrome.runtime.onStartup.addListener(() => {
  backgroundService.initialize();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  backgroundService.handleMessage(message, sendResponse);
  return true; // Keep message channel open for async response
});

// Handle chrome alarms for periodic glucose updates and watchdog recovery
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === backgroundService.ALARM_NAME) {
    console.log(
      "⏰ Glucose update alarm triggered at",
      new Date().toLocaleTimeString(),
    );
    try {
      await backgroundService.updateGlucoseData();
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const url = error.config?.url;
        console.error(
          `❌ Alarm-triggered update failed: HTTP ${status || "N/A"} (${url || "unknown endpoint"})`,
          error.response?.data || error.message,
        );
      } else {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        console.error("❌ Alarm-triggered update failed:", errorMessage);
      }
    }
  } else if (alarm.name === backgroundService.WATCHDOG_ALARM_NAME) {
    try {
      await backgroundService.handleWatchdog();
    } catch (error) {
      console.error("❌ Watchdog alarm failed:", error);
    }
  }
});

// Handle service worker lifecycle
self.addEventListener("activate", () => {
  console.log("CGM Extension Service Worker Activated");
  backgroundService.initialize();
});
