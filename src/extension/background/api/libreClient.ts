import axios, { type AxiosRequestConfig } from "axios";
import { ChromeStorage } from "../../utils/storage";
import { isRecord } from "../../utils/guards";
import {
  buildApiBaseUrl,
  buildNoMeasurementDetail,
  DEFAULT_API_BASE_URL,
  inspectApiStatusEnvelope,
  isAllowedApiBaseUrl,
  isValidApiVersion,
  LibreApiError,
} from "../../utils/libreApiResilience";
import type {
  ApiResponse,
  ConnectionItem,
  ConnectionsResponse,
  GlucoseData,
  GraphResponse,
  LoginResponse,
} from "../../../types";

const DEFAULT_API_VERSION = "4.16.0";
const REQUEST_TIMEOUT_MS = 15_000;

/** Endpoint names used in logs and errors instead of URLs (URLs contain the patientId). */
type EndpointName = "login" | "connections" | "graph";

/** HTTP-level failure without URL, headers or response body. */
export class LibreHttpError extends Error {
  readonly status?: number;
  readonly endpoint: EndpointName;

  constructor(endpoint: EndpointName, status?: number, serverMessage?: string) {
    super(
      serverMessage ||
        `HTTP ${status ?? "N/A"} from LibreLinkUp (${endpoint} request)`,
    );
    this.name = "LibreHttpError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

const apiClient = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
});

const setBaseUrl = (url: string): void => {
  apiClient.defaults.baseURL = url;
};

export const getApiHost = (): string => {
  try {
    return new URL(apiClient.defaults.baseURL ?? DEFAULT_API_BASE_URL).host;
  } catch {
    return "unknown";
  }
};

export const resetApiBaseUrl = (): void => {
  setBaseUrl(DEFAULT_API_BASE_URL);
};

const ensureBaseUrlLoaded = async (): Promise<void> => {
  const storedBaseUrl = await ChromeStorage.getApiBaseUrl();
  if (!storedBaseUrl) {
    return;
  }
  if (!isAllowedApiBaseUrl(storedBaseUrl)) {
    console.warn("Ignoring invalid stored API base URL");
    await ChromeStorage.clearApiBaseUrl();
    setBaseUrl(DEFAULT_API_BASE_URL);
    return;
  }
  setBaseUrl(storedBaseUrl);
};

const persistRedirectRegion = async (region: string): Promise<void> => {
  const newApiUrl = buildApiBaseUrl(region);
  setBaseUrl(newApiUrl);
  await ChromeStorage.setApiBaseUrl(newApiUrl);
  console.log(`Region redirect detected, using API host ${getApiHost()}`);
};

const updateAxiosHeaders = async (): Promise<void> => {
  const storedVersion = await ChromeStorage.getApiMinimumVersion();
  const version =
    storedVersion && isValidApiVersion(storedVersion)
      ? storedVersion
      : DEFAULT_API_VERSION;

  apiClient.defaults.headers.common = {
    ...apiClient.defaults.headers.common,
    "accept-encoding": "gzip",
    "cache-control": "no-cache",
    connection: "Keep-Alive",
    "content-type": "application/json",
    product: "llu.android",
    version,
  };
};

const getMinimumVersion = (error: unknown): string | undefined => {
  if (!axios.isAxiosError(error) || error.response?.status !== 403) {
    return undefined;
  }
  const body: unknown = error.response.data;
  const data = isRecord(body) && isRecord(body.data) ? body.data : undefined;
  const version = data?.minimumVersion;
  return typeof version === "string" && isValidApiVersion(version)
    ? version
    : undefined;
};

/** Stores a server-requested minimum API version. Returns true if a retry makes sense. */
const handleMinimumVersionError = async (error: unknown): Promise<boolean> => {
  const minimumVersion = getMinimumVersion(error);
  if (!minimumVersion) {
    return false;
  }
  console.log(`🔄 API requires minimum version ${minimumVersion}`);
  await ChromeStorage.setApiMinimumVersion(minimumVersion);
  await updateAxiosHeaders();
  return true;
};

const getServerErrorMessage = (body: unknown): string | undefined => {
  const errorObj = isRecord(body) && isRecord(body.error) ? body.error : null;
  const message = errorObj?.message;
  return typeof message === "string" && message.length > 0
    ? message
    : undefined;
};

const toLibreHttpError = (
  endpoint: EndpointName,
  error: unknown,
): LibreHttpError | unknown => {
  if (!axios.isAxiosError(error)) {
    return error;
  }
  const serverMessage =
    endpoint === "login"
      ? getServerErrorMessage(error.response?.data)
      : undefined;
  return new LibreHttpError(endpoint, error.response?.status, serverMessage);
};

const throwOnStatusError = (payload: unknown): { redirectRegion?: string } => {
  const result = inspectApiStatusEnvelope(payload);
  switch (result.kind) {
    case "redirect":
      return { redirectRegion: result.region };
    case "invalidRedirect":
      throw new LibreApiError(
        "invalidRedirect",
        "LibreLinkUp returned an invalid region redirect.",
      );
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

/**
 * Performs one LibreLinkUp request. Retries once after a server-requested
 * API version update and once after a region redirect.
 */
const request = async <T>(
  endpoint: EndpointName,
  config: AxiosRequestConfig,
  retried: { version: boolean; redirect: boolean } = {
    version: false,
    redirect: false,
  },
): Promise<T> => {
  await ensureBaseUrlLoaded();
  await updateAxiosHeaders();

  let payload: T;
  try {
    const response = await apiClient.request<T>(config);
    payload = response.data;
  } catch (error) {
    if (!retried.version && (await handleMinimumVersionError(error))) {
      return request(endpoint, config, { ...retried, version: true });
    }
    throw toLibreHttpError(endpoint, error);
  }

  const { redirectRegion } = throwOnStatusError(payload);
  if (redirectRegion && !retried.redirect) {
    await persistRedirectRegion(redirectRegion);
    return request(endpoint, config, { ...retried, redirect: true });
  }
  return payload;
};

const sha256 = async (message: string): Promise<string> => {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

const isAuthFailure = (error: unknown): boolean =>
  (error instanceof LibreHttpError &&
    (error.status === 401 || error.status === 403)) ||
  (error instanceof LibreApiError && error.code === "apiError");

export type GlucoseFetchResult = {
  data: GlucoseData[];
  currentMeasurement?: GlucoseData;
};

export class LibreViewAPI {
  private auth: ApiResponse | null = null;
  private lastConnectionReading: GlucoseData | undefined = undefined;

  private async login(
    email: string,
    password: string,
  ): Promise<{ jwtToken: string; accountId: string }> {
    const loginResponse = await request<LoginResponse>("login", {
      method: "POST",
      url: "/llu/auth/login",
      data: { email, password },
    });

    const jwtToken = loginResponse?.data?.authTicket?.token;
    const accountId = loginResponse?.data?.user?.id;

    if (!jwtToken) {
      throw new Error(loginResponse?.error?.message || "Authentication failed");
    }
    if (!accountId) throw new Error("Account ID not found");

    return { jwtToken, accountId };
  }

  private async fetchConnectionDetails(
    jwtToken: string,
    accountIdHash: string,
  ): Promise<{ patientId: string; latestReading?: GlucoseData }> {
    const connectionsPayload = await request<ConnectionsResponse>(
      "connections",
      {
        method: "GET",
        url: "/llu/connections",
        headers: {
          authorization: `Bearer ${jwtToken}`,
          "account-id": accountIdHash,
        },
      },
    );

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

  /** Logs in with the given credentials and keeps the resulting session. */
  async authenticateWith(email: string, password: string): Promise<void> {
    const { jwtToken, accountId } = await this.login(email, password);
    const accountIdHash = await sha256(accountId);
    const { patientId, latestReading } = await this.fetchConnectionDetails(
      jwtToken,
      accountIdHash,
    );
    this.lastConnectionReading = latestReading;
    this.auth = { jwtToken, accountIdHash, patientId };
  }

  private async authenticate(): Promise<ApiResponse> {
    const credentials = await ChromeStorage.getCredentials();
    if (!credentials.email || !credentials.password) {
      throw new Error(
        "No credentials stored. Please configure in extension popup.",
      );
    }
    await this.authenticateWith(credentials.email, credentials.password);
    if (!this.auth) {
      throw new Error("Authentication required");
    }
    return this.auth;
  }

  private async reauthenticate(reason: string): Promise<void> {
    console.log(`🔑 ${reason} - attempting re-authentication...`);
    this.auth = null;
    await this.authenticate();
  }

  private async fetchGraph(auth: ApiResponse): Promise<GraphResponse> {
    return request<GraphResponse>("graph", {
      method: "GET",
      url: `/llu/connections/${encodeURIComponent(auth.patientId)}/graph`,
      headers: {
        authorization: `Bearer ${auth.jwtToken}`,
        "account-id": auth.accountIdHash,
      },
    });
  }

  async fetchGlucoseData(
    isRetryAfterReauth: boolean = false,
  ): Promise<GlucoseFetchResult> {
    const auth = this.auth ?? (await this.authenticate());

    let graphResponse: GraphResponse;
    try {
      graphResponse = await this.fetchGraph(auth);
    } catch (error) {
      if (!isRetryAfterReauth && isAuthFailure(error)) {
        await this.reauthenticate(
          error instanceof Error ? error.message : "Auth failure",
        );
        return this.fetchGlucoseData(true);
      }
      throw error;
    }

    const currentMeasurement =
      graphResponse?.data?.connection?.glucoseMeasurement ??
      graphResponse?.data?.connection?.glucoseItem;
    const graphData = graphResponse?.data?.graphData || [];

    if (currentMeasurement || graphData.length > 0) {
      return { data: graphData, currentMeasurement };
    }

    const detail = buildNoMeasurementDetail(getApiHost(), graphResponse);
    if (!isRetryAfterReauth) {
      await this.reauthenticate(`Empty /graph response (${detail})`);
      return this.fetchGlucoseData(true);
    }

    if (this.lastConnectionReading) {
      console.log(
        `⚠️ /graph remained empty (${detail}) - using /llu/connections fallback`,
      );
      return {
        data: [this.lastConnectionReading],
        currentMeasurement: this.lastConnectionReading,
      };
    }

    throw new LibreApiError(
      "noMeasurementData",
      `No recent glucose measurement available (${detail}).`,
    );
  }

  resetAuth(): void {
    console.log("🔄 Resetting LibreViewAPI auth cache...");
    this.auth = null;
    this.lastConnectionReading = undefined;
  }
}
