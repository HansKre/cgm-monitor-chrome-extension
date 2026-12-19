export type StatusInspectionResult =
  | { kind: "ok" }
  | { kind: "redirect"; region: string }
  | { kind: "termsRequired"; stepType?: string }
  | { kind: "apiError"; status: number; message?: string };

export type LibreApiErrorCode =
  "termsAcceptanceRequired" | "apiError" | "noMeasurementData";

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

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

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
      return { kind: "redirect", region };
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
