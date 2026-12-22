import React from "react";

export const CredentialsStorageInfo: React.FC = () => (
  <div data-testid="credentials-storage-info" className="settings-info">
    Enter your LibreLinkUp app credentials (not LibreView!) to enable automatic
    glucose monitoring. Your credentials are stored unencrypted in Chrome
    extension storage and synced to your Google account via Chrome Sync. Glucose
    readings are stored only in this browser.
  </div>
);
