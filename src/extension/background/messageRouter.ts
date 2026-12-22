import { ChromeStorage } from "../utils/storage";
import { toErrorMessage } from "../utils/errors";
import { isMessage } from "../messages";
import type { Message, MessageResponse, ResponseData } from "../messages";
import type { GlucoseService } from "./glucoseService";

type AnyResponse = MessageResponse<Message["type"]>;

const handle = async (
  service: GlucoseService,
  message: Message,
): Promise<ResponseData<Message["type"]>> => {
  switch (message.type) {
    case "GET_GLUCOSE_DATA":
      return ChromeStorage.getGlucoseData();
    case "FORCE_UPDATE":
      console.log("Force update requested from popup");
      await service.updateGlucoseData(true);
      return ChromeStorage.getGlucoseData();
    case "GET_CREDENTIAL_STATUS":
      return service.getCredentialStatus();
    case "UPDATE_CREDENTIALS":
      await service.saveCredentials(
        message.credentials.email,
        message.credentials.password,
      );
      return undefined;
    case "DELETE_CREDENTIALS":
      await service.deleteCredentials();
      return undefined;
  }
};

/** Routes popup messages; ignores anything not sent by this extension. */
export const createMessageListener =
  (service: GlucoseService) =>
  (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: AnyResponse) => void,
  ): boolean => {
    if (sender.id !== chrome.runtime.id) {
      return false;
    }
    if (!isMessage(message)) {
      sendResponse({ success: false, error: "Unknown message type" });
      return false;
    }
    handle(service, message)
      .then((data) => sendResponse({ success: true, data }))
      .catch((error: unknown) =>
        sendResponse({ success: false, error: toErrorMessage(error) }),
      );
    return true; // Keep the channel open for the async response
  };
