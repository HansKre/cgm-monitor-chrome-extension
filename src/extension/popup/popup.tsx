import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GlucoseChart } from "./components/GlucoseChart";
import { GlucoseStatus } from "./components/GlucoseStatus";
import { SettingsForm } from "./components/SettingsForm";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useCredentials } from "./hooks/useCredentials";
import { useGlucoseData } from "./hooks/useGlucoseData";
import {
  calculateDelta,
  getLatestReading,
  resolveTrendArrow,
} from "../utils/trendUtils";

type PopupTab = "graph" | "settings";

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

  const latestReading = getLatestReading(glucoseData.data || []);
  const trendArrow = resolveTrendArrow(latestReading, glucoseData.data || []);
  const delta = calculateDelta(latestReading, glucoseData.data || []);

  const handleGraphTabClick = () => {
    if (currentTab === null) {
      return;
    }

    if (currentTab === "graph") {
      // re-render content of graph-tab
      // so that animations are shown again
      setGraphRenderKey((prev) => prev + 1);
    } else {
      setCurrentTab("graph");
    }
  };

  return (
    <div data-testid="popup-app" className="container">
      <div data-testid="header" className="header">
        <h1>
          <img
            src="../icons/icon128.png"
            alt=""
            width="24"
            height="24"
            style={{ verticalAlign: "middle", marginRight: "8px" }}
          />{" "}
          CGM Glucose Monitor
        </h1>
      </div>

      <div data-testid="tabs" className="tabs">
        <button
          data-testid="tab-graph"
          className={`tab ${currentTab === "graph" ? "active" : ""}`}
          onClick={handleGraphTabClick}
          disabled={!credentialsLoaded}
        >
          Graph
        </button>
        <button
          data-testid="tab-settings"
          className={`tab ${currentTab === "settings" ? "active" : ""}`}
          onClick={() => setCurrentTab("settings")}
          disabled={!credentialsLoaded}
        >
          Settings
        </button>
      </div>

      <div data-testid="tab-content" className="tab-content">
        {!credentialsLoaded && (
          <div className="loading">Loading settings...</div>
        )}

        {currentTab === "graph" && (
          <div key={graphRenderKey} className="tab-pane active">
            <GlucoseStatus
              value={glucoseData.value}
              lastUpdate={glucoseData.lastUpdate}
              loading={loading}
              onRefresh={forceUpdate}
              isStale={glucoseData.isStale}
              lastError={glucoseData.lastError}
              isAutoHealing={isAutoHealing}
              trendArrow={trendArrow}
              delta={delta}
            />

            <GlucoseChart
              data={glucoseData.data || []}
              currentValue={glucoseData.value}
              lastUpdate={glucoseData.lastUpdate}
              isStale={glucoseData.isStale}
              trendArrow={trendArrow}
              delta={delta}
              error={error}
              loading={loading}
            />
          </div>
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

// Initialize the React app
const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(
    <ThemeProvider>
      <PopupApp />
    </ThemeProvider>,
  );
}
