import { isRecord } from "./utils/guards";
import type { StoredGlucoseSnapshot } from "./utils/storage";

export type Credentials = {
  email: string;
  password: string;
};

export type CredentialStatus = {
  hasCredentials: boolean;
  email: string;
};

export type Message =
  | { type: "GET_GLUCOSE_DATA" }
  | { type: "FORCE_UPDATE" }
  | { type: "GET_CREDENTIAL_STATUS" }
  | { type: "UPDATE_CREDENTIALS"; credentials: Credentials }
  | { type: "DELETE_CREDENTIALS" };

export type MessageType = Message["type"];

type ResponseDataMap = {
  GET_GLUCOSE_DATA: StoredGlucoseSnapshot;
  FORCE_UPDATE: StoredGlucoseSnapshot;
  GET_CREDENTIAL_STATUS: CredentialStatus;
  UPDATE_CREDENTIALS: undefined;
  DELETE_CREDENTIALS: undefined;
};

export type ResponseData<T extends MessageType> = ResponseDataMap[T];

export type MessageResponse<T extends MessageType> =
  { success: true; data: ResponseData<T> } | { success: false; error: string };

const isCredentials = (value: unknown): value is Credentials =>
  isRecord(value) &&
  typeof value.email === "string" &&
  typeof value.password === "string";

const isGlucoseSnapshot = (value: unknown): value is StoredGlucoseSnapshot =>
  isRecord(value) &&
  typeof value.isStale === "boolean" &&
  (value.data === undefined || Array.isArray(value.data));

const isCredentialStatus = (value: unknown): value is CredentialStatus =>
  isRecord(value) &&
  typeof value.hasCredentials === "boolean" &&
  typeof value.email === "string";

const RESPONSE_DATA_GUARDS: {
  [T in MessageType]: (value: unknown) => boolean;
} = {
  GET_GLUCOSE_DATA: isGlucoseSnapshot,
  FORCE_UPDATE: isGlucoseSnapshot,
  GET_CREDENTIAL_STATUS: isCredentialStatus,
  UPDATE_CREDENTIALS: (value) => value === undefined,
  DELETE_CREDENTIALS: (value) => value === undefined,
};

/** Runtime validation for messages arriving at the background service worker. */
export const isMessage = (value: unknown): value is Message => {
  if (!isRecord(value) || typeof value.type !== "string") {
    return false;
  }
  switch (value.type) {
    case "GET_GLUCOSE_DATA":
    case "FORCE_UPDATE":
    case "GET_CREDENTIAL_STATUS":
    case "DELETE_CREDENTIALS":
      return true;
    case "UPDATE_CREDENTIALS":
      return isCredentials(value.credentials);
    default:
      return false;
  }
};

const toMessageResponse = <T extends MessageType>(
  type: T,
  response: unknown,
): MessageResponse<T> => {
  if (!isRecord(response) || typeof response.success !== "boolean") {
    return { success: false, error: "No response from background script" };
  }
  if (!response.success) {
    return {
      success: false,
      error:
        typeof response.error === "string" ? response.error : "Unknown error",
    };
  }
  if (!RESPONSE_DATA_GUARDS[type](response.data)) {
    return { success: false, error: "Invalid response from background script" };
  }
  // Shape checked by RESPONSE_DATA_GUARDS above
  return { success: true, data: response.data as ResponseData<T> };
};

/** Typed wrapper around chrome.runtime.sendMessage for popup → background messages. */
export const sendMessage = <M extends Message>(
  message: M,
): Promise<MessageResponse<M["type"]>> =>
  new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response: unknown) => {
      if (chrome.runtime.lastError) {
        resolve({
          success: false,
          error: chrome.runtime.lastError.message ?? "Messaging error",
        });
        return;
      }
      resolve(toMessageResponse<M["type"]>(message.type, response));
    });
  });
