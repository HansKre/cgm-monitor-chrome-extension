import React from "react";

export type PopupTab = "graph" | "settings";

type Props = {
  currentTab: PopupTab | null;
  disabled: boolean;
  onGraphClick: () => void;
  onSettingsClick: () => void;
};

export const PopupTabs: React.FC<Props> = ({
  currentTab,
  disabled,
  onGraphClick,
  onSettingsClick,
}) => (
  <div data-testid="popup-tabs" className="tabs">
    <button
      data-testid="tab-graph"
      className={`tab ${currentTab === "graph" ? "active" : ""}`}
      onClick={onGraphClick}
      disabled={disabled}
    >
      Graph
    </button>
    <button
      data-testid="tab-settings"
      className={`tab ${currentTab === "settings" ? "active" : ""}`}
      onClick={onSettingsClick}
      disabled={disabled}
    >
      Settings
    </button>
  </div>
);
