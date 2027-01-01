import React from "react";

export const ExtensionVersion: React.FC = () => (
  <span
    data-testid="extension-version"
    style={{
      fontSize: "11px",
      fontWeight: 400,
      color: "var(--text-secondary)",
    }}
  >
    v{chrome.runtime.getManifest().version}
  </span>
);
