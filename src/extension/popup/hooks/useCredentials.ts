import { useCallback, useEffect, useRef, useState } from "react";
import { sendMessage } from "../../messages";
import type { Credentials } from "../../messages";

export type SaveMessage = {
  text: string;
  type: "success" | "error";
};

const SAVE_MESSAGE_DURATION_MS = 5000;

/**
 * Credential form state. The stored password never reaches the popup: the
 * background only reports whether credentials exist and the stored email.
 * Entered passwords are sent to the background once on save.
 */
export const useCredentials = () => {
  const [credentials, setCredentials] = useState<Credentials>({
    email: "",
    password: "",
  });
  const [credentialsLoaded, setCredentialsLoaded] = useState(false);
  const [hasStoredCredentials, setHasStoredCredentials] = useState(false);
  const [isSavingCredentials, setIsSavingCredentials] = useState(false);
  const [saveMessage, setSaveMessage] = useState<SaveMessage | null>(null);
  const messageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const showMessage = useCallback((message: SaveMessage) => {
    if (!mountedRef.current) {
      return;
    }
    setSaveMessage(message);
    if (messageTimerRef.current) {
      clearTimeout(messageTimerRef.current);
    }
    messageTimerRef.current = setTimeout(
      () => setSaveMessage(null),
      SAVE_MESSAGE_DURATION_MS,
    );
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    sendMessage({ type: "GET_CREDENTIAL_STATUS" })
      .then((response) => {
        if (!mountedRef.current) {
          return;
        }
        if (response.success) {
          setHasStoredCredentials(response.data.hasCredentials);
          setCredentials({ email: response.data.email, password: "" });
        } else {
          console.error("Failed to load credentials:", response.error);
        }
      })
      .finally(() => {
        if (mountedRef.current) {
          setCredentialsLoaded(true);
        }
      });

    return () => {
      mountedRef.current = false;
      if (messageTimerRef.current) {
        clearTimeout(messageTimerRef.current);
      }
    };
  }, []);

  const saveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingCredentials) {
      return;
    }

    if (!credentials.email || !credentials.password) {
      showMessage({
        text: "Please fill in both email and password.",
        type: "error",
      });
      return;
    }

    setIsSavingCredentials(true);
    setSaveMessage(null);

    const response = await sendMessage({
      type: "UPDATE_CREDENTIALS",
      credentials,
    });

    if (!mountedRef.current) {
      return;
    }
    setIsSavingCredentials(false);

    if (response.success) {
      setHasStoredCredentials(true);
      setCredentials({ ...credentials, password: "" });
      showMessage({
        text: "Credentials saved successfully! Glucose data will update automatically.",
        type: "success",
      });
    } else {
      showMessage({
        text: `Failed to save credentials: ${response.error}`,
        type: "error",
      });
    }
  };

  const deleteCredentials = async () => {
    const response = await sendMessage({ type: "DELETE_CREDENTIALS" });
    if (!mountedRef.current) {
      return;
    }
    if (response.success) {
      setHasStoredCredentials(false);
      setCredentials({ email: "", password: "" });
      showMessage({
        text: "Credentials and stored glucose data deleted.",
        type: "success",
      });
    } else {
      showMessage({
        text: `Failed to delete credentials: ${response.error}`,
        type: "error",
      });
    }
  };

  return {
    credentials,
    credentialsLoaded,
    hasStoredCredentials,
    isSavingCredentials,
    setCredentials,
    saveCredentials,
    deleteCredentials,
    saveMessage,
  };
};
