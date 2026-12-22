import { isRecord } from "./guards";

export type StatusInspectionResult =
  | { kind: "ok" }
  | { kind: "redirect"; region: string }
  | { kind: "invalidRedirect" }
  | { kind: "termsRequired"; stepType?: string }
  | { kind: "apiError"; status: number; message?: string };

export type LibreApiErrorCode =
  | "termsAcceptanceRequired"
  | "apiError"
  | "noMeasurementData"
  | "invalidRedirect";

export const DEFAULT_API_BASE_URL = "https://api.libreview.io";

const REGION_PATTERN = /^[a-z]{2,4}\d?$/i;
const API_HOST_PATTERN = /^api(-[a-z0-9]+)?\.libreview\.io$/;
const API_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** True for LibreLinkUp region codes like "de", "eu", "eu2", "ap". */
export const isValidRegion = (region: string): boolean =>
  REGION_PATTERN.test(region);

/** Builds the API base URL for a validated region; throws for anything else. */
export const buildApiBaseUrl = (region?: string): string => {
  if (region === undefined) {
    return DEFAULT_API_BASE_URL;
  }
  if (!isValidRegion(region)) {
    throw new LibreApiError(
      "invalidRedirect",
      "LibreLinkUp returned an invalid region redirect.",
    );
  }
  return `https://api-${region.toLowerCase()}.libreview.io`;
};

/** True only for https URLs on api.libreview.io or api-<region>.libreview.io without path/credentials. */
export const isAllowedApiBaseUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      API_HOST_PATTERN.test(parsed.hostname) &&
      parsed.port === "" &&
      parsed.username === "" &&
      parsed.password === "" &&
      (parsed.pathname === "/" || parsed.pathname === "") &&
      parsed.search === "" &&
      parsed.hash === ""
    );
  } catch {
    return false;
  }
};

/** True for plain semver versions like "4.16.0". */
export const isValidApiVersion = (version: string): boolean =>
  API_VERSION_PATTERN.test(version);

export class LibreApiError extends Error {
  readonly code: LibreApiErrorCode;
  readonly apiStatus?: number;

  constructor(code: LibreApiErrorCode, message: string, apiStatus?: number) {
    super(message);
    this.name = "LibreApiError";
    this.code = code;
    this.apiStatus = apiStatus;
  }
}

const getStringField = (
  obj: Record<string, unknown> | undefined,
  key: string,
): string | undefined => {
  if (!obj) {
    return undefined;
  }
  const value = obj[key];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
};

/**
 * Inspects a LibreLinkUp HTTP 2xx JSON envelope for redirects, terms acceptance
 * prompts (`status: 4`), or other non-zero API status errors.
 * Works safely whether `data` is an object (`/graph`, `/login`) or an array (`/connections`).
 */
export const inspectApiStatusEnvelope = (
  payload: unknown,
): StatusInspectionResult => {
  if (!isRecord(payload)) {
    return { kind: "ok" };
  }

  const dataObj = isRecord(payload.data) ? payload.data : undefined;
  const errorObj = isRecord(payload.error) ? payload.error : undefined;
  const stepObj = dataObj && isRecord(dataObj.step) ? dataObj.step : undefined;

  if (dataObj && dataObj.redirect === true) {
    const region = getStringField(dataObj, "region");
    if (region) {
      return isValidRegion(region)
        ? { kind: "redirect", region }
        : { kind: "invalidRedirect" };
    }
  }

  const status = payload.status;
  if (status === 4) {
    const stepType =
      getStringField(stepObj, "type") ??
      getStringField(stepObj, "componentName");
    return { kind: "termsRequired", stepType };
  }

  if (typeof status === "number" && status !== 0) {
    return {
      kind: "apiError",
      status,
      message: getStringField(errorObj, "message"),
    };
  }

  return { kind: "ok" };
};

/**
 * Builds an anonymized, PII-free diagnostic summary when a `/graph` response
 * yields no usable glucose reading.
 */
export const buildNoMeasurementDetail = (
  host: string,
  payload: unknown,
): string => {
  if (!isRecord(payload)) {
    return `host=${host} nonObjectPayload=true`;
  }

  const statusStr =
    typeof payload.status === "number" ? String(payload.status) : "nil";
  const dataObj = isRecord(payload.data) ? payload.data : undefined;
  const connObj =
    dataObj && isRecord(dataObj.connection) ? dataObj.connection : undefined;
  const gmObj =
    connObj && isRecord(connObj.glucoseMeasurement)
      ? connObj.glucoseMeasurement
      : undefined;
  const giObj =
    connObj && isRecord(connObj.glucoseItem) ? connObj.glucoseItem : undefined;
  const graphDataCount =
    dataObj && Array.isArray(dataObj.graphData) ? dataObj.graphData.length : -1;
  const gmTs = getStringField(gmObj, "Timestamp") ?? "nil";
  const gmFactoryTs = getStringField(gmObj, "FactoryTimestamp") ?? "nil";
  const keys = Object.keys(payload).sort().join(",");

  return `host=${host} status=${statusStr} conn=${connObj !== undefined} gm=${gmObj !== undefined} gmTs=${gmTs} gmFactoryTs=${gmFactoryTs} gi=${giObj !== undefined} graphData=${graphDataCount} keys=[${keys}]`;
};
