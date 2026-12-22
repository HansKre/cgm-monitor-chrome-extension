import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GraphTab } from "./components/GraphTab";
import { PopupHeader } from "./components/PopupHeader";
import { PopupTabs } from "./components/PopupTabs";
import type { PopupTab } from "./components/PopupTabs";
import { SettingsForm } from "./components/SettingsForm";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useCredentials } from "./hooks/useCredentials";
import { useGlucoseData } from "./hooks/useGlucoseData";

const PopupApp: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<PopupTab | null>(null);
  const [graphRenderKey, setGraphRenderKey] = useState(0);
  const { glucoseData, loading, isAutoHealing, error, forceUpdate } =
    useGlucoseData(currentTab);
  const {
    credentials,
    credentialsLoaded,
    hasStoredCredentials,
    isSavingCredentials,
    setCredentials,
    saveCredentials,
    deleteCredentials,
    saveMessage,
  } = useCredentials();

  useEffect(() => {
    if (!credentialsLoaded || currentTab !== null) {
      return;
    }
    setCurrentTab(hasStoredCredentials ? "graph" : "settings");
  }, [credentialsLoaded, currentTab, hasStoredCredentials]);

  const handleGraphTabClick = () => {
    if (currentTab === null) {
      return;
    }
    if (currentTab === "graph") {
      // Remount the graph tab so animations replay
      setGraphRenderKey((prev) => prev + 1);
    } else {
      setCurrentTab("graph");
    }
  };

  return (
    <div data-testid="popup-app" className="container">
      <PopupHeader />
      <PopupTabs
        currentTab={currentTab}
        disabled={!credentialsLoaded}
        onGraphClick={handleGraphTabClick}
        onSettingsClick={() => setCurrentTab("settings")}
      />

      <div data-testid="tab-content" className="tab-content">
        {!credentialsLoaded && (
          <div data-testid="settings-loading" className="loading">
            Loading settings...
          </div>
        )}

        {currentTab === "graph" && (
          <GraphTab
            key={graphRenderKey}
            glucoseData={glucoseData}
            loading={loading}
            isAutoHealing={isAutoHealing}
            error={error}
            onRefresh={forceUpdate}
          />
        )}

        {currentTab === "settings" && (
          <SettingsForm
            credentials={credentials}
            isSavingCredentials={isSavingCredentials}
            setCredentials={setCredentials}
            onSubmit={saveCredentials}
            onDelete={deleteCredentials}
            saveMessage={saveMessage}
          />
        )}
      </div>
    </div>
  );
};

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <ThemeProvider>
      <PopupApp />
    </ThemeProvider>,
  );
}
