import React from "react";
import type { Credentials } from "../../messages";
import type { SaveMessage } from "../hooks/useCredentials";
import { useTheme } from "../contexts/ThemeContext";
import { SaveMessageDisplay } from "./SaveMessageDisplay";

type Props = {
  credentials: Credentials;
  isSavingCredentials: boolean;
  setCredentials: (credentials: Credentials) => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete: () => void;
  saveMessage: SaveMessage | null;
};

export const CredentialsForm: React.FC<Props> = ({
  credentials,
  isSavingCredentials,
  setCredentials,
  onSubmit,
  onDelete,
  saveMessage,
}) => {
  const { themeColors } = useTheme();

  return (
    <form data-testid="credentials-form" onSubmit={onSubmit}>
      <div data-testid="credentials-form-email" className="form-group">
        <label htmlFor="email">Email:</label>
        <input
          type="email"
          id="email"
          value={credentials.email}
          onChange={(e) =>
            setCredentials({ ...credentials, email: e.target.value })
          }
          placeholder="your@email.com"
          required
        />
      </div>

      <div data-testid="credentials-form-password" className="form-group">
        <label htmlFor="password">Password:</label>
        <input
          type="password"
          id="password"
          value={credentials.password}
          onChange={(e) =>
            setCredentials({ ...credentials, password: e.target.value })
          }
          placeholder="Your password"
          required
        />
      </div>

      <button
        data-testid="save-credentials-button"
        type="submit"
        className="btn"
        disabled={isSavingCredentials}
      >
        <span className="btn-content">
          {isSavingCredentials && (
            <span className="button-spinner" aria-hidden="true" />
          )}
          <span>
            {isSavingCredentials
              ? "Validating credentials..."
              : "Save Credentials"}
          </span>
        </span>
      </button>

      <button
        data-testid="delete-credentials-button"
        type="button"
        className="btn"
        style={{
          marginTop: "8px",
          background: themeColors.interactive.danger,
        }}
        onClick={onDelete}
        disabled={isSavingCredentials}
      >
        Delete Credentials
      </button>

      <SaveMessageDisplay message={saveMessage} />
    </form>
  );
};
