import React from "react";
import type { SaveMessage } from "../hooks/useCredentials";

type Props = {
  message: SaveMessage | null;
};

export const SaveMessageDisplay: React.FC<Props> = ({ message }) => {
  if (!message) return null;

  return (
    <div
      data-testid="save-message-display"
      className={message.type === "success" ? "success-message" : "error"}
    >
      {message.text}
    </div>
  );
};
