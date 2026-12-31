import React from "react";
import type { Credentials } from "../../messages";
import type { SaveMessage } from "../hooks/useCredentials";
import { CredentialsForm } from "./CredentialsForm";
import { CredentialsStorageInfo } from "./CredentialsStorageInfo";
import { SettingsDisclaimer } from "./SettingsDisclaimer";
import { TrendDetectionSettings } from "./TrendDetectionSettings";
import { ThemeToggle } from "./ThemeToggle";

type Props = {
  credentials: Credentials;
  isSavingCredentials: boolean;
  setCredentials: (credentials: Credentials) => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete: () => void;
  saveMessage: SaveMessage | null;
};

export const SettingsForm: React.FC<Props> = (props) => (
  <div data-testid="settings-form" className="tab-pane active">
    <SettingsDisclaimer />
    <CredentialsStorageInfo />
    <CredentialsForm {...props} />
    <ThemeToggle />
    <TrendDetectionSettings />
  </div>
);
