import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useTrendSettings } from "../hooks/useTrendSettings";
import {
  DEFAULT_TREND_CONFIG,
  TREND_BASELINE_BOUNDS,
  TREND_DEVIATION_BOUNDS,
  getOvershootTriggerRate,
} from "../utils/trendDetection";

/** Settings card for expected rise/fall rates and the shared overshoot threshold. */
export const TrendDetectionSettings: React.FC = () => {
  const { themeColors } = useTheme();
  const {
    config,
    setRiseBaselineRate,
    setFallBaselineRate,
    setDeviationThreshold,
    resetDefaults,
  } = useTrendSettings();

  const riseTrigger = getOvershootTriggerRate(config, "rising").toFixed(1);
  const fallTrigger = getOvershootTriggerRate(config, "falling").toFixed(1);
  const isDefault =
    config.riseBaselineRatePer10Min ===
      DEFAULT_TREND_CONFIG.riseBaselineRatePer10Min &&
    config.fallBaselineRatePer10Min ===
      DEFAULT_TREND_CONFIG.fallBaselineRatePer10Min &&
    config.deviationThresholdPercent ===
      DEFAULT_TREND_CONFIG.deviationThresholdPercent;

  return (
    <div
      data-testid="trend-detection-settings"
      style={{
        marginTop: "4px",
        marginBottom: "20px",
        padding: "12px",
        borderRadius: "8px",
        background: themeColors.background.secondary,
        border: `1px solid ${themeColors.border.primary}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "10px",
        }}
      >
        <span
          style={{
            fontSize: "14px",
            fontWeight: 500,
            color: themeColors.text.primary,
          }}
        >
          Trend Detection
        </span>
        {!isDefault && (
          <button
            data-testid="trend-settings-reset"
            type="button"
            onClick={resetDefaults}
            style={{
              background: "transparent",
              border: "none",
              color: themeColors.interactive.primary,
              fontSize: "12px",
              cursor: "pointer",
              padding: "2px 4px",
            }}
          >
            Reset
          </button>
        )}
      </div>

      <div style={{ marginBottom: "10px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "12px",
            marginBottom: "4px",
            color: themeColors.text.secondary,
          }}
        >
          <label htmlFor="rise-baseline-input">Expected Rise Rate</label>
          <span
            data-testid="rise-baseline-value"
            style={{
              color: themeColors.text.primary,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {config.riseBaselineRatePer10Min} mg/dL / 10 min
          </span>
        </div>
        <input
          id="rise-baseline-input"
          data-testid="rise-baseline-input"
          type="range"
          min={TREND_BASELINE_BOUNDS.min}
          max={TREND_BASELINE_BOUNDS.max}
          step={1}
          value={config.riseBaselineRatePer10Min}
          onChange={(e) => setRiseBaselineRate(Number(e.target.value))}
          style={{ width: "100%" }}
        />
      </div>

      <div style={{ marginBottom: "10px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "12px",
            marginBottom: "4px",
            color: themeColors.text.secondary,
          }}
        >
          <label htmlFor="fall-baseline-input">Expected Fall Rate</label>
          <span
            data-testid="fall-baseline-value"
            style={{
              color: themeColors.text.primary,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {config.fallBaselineRatePer10Min} mg/dL / 10 min
          </span>
        </div>
        <input
          id="fall-baseline-input"
          data-testid="fall-baseline-input"
          type="range"
          min={TREND_BASELINE_BOUNDS.min}
          max={TREND_BASELINE_BOUNDS.max}
          step={1}
          value={config.fallBaselineRatePer10Min}
          onChange={(e) => setFallBaselineRate(Number(e.target.value))}
          style={{ width: "100%" }}
        />
      </div>

      <div style={{ marginBottom: "8px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "12px",
            marginBottom: "4px",
            color: themeColors.text.secondary,
          }}
        >
          <label htmlFor="rise-deviation-input">Overshoot Threshold</label>
          <span
            data-testid="rise-deviation-value"
            style={{
              color: themeColors.text.primary,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            +{config.deviationThresholdPercent}%
          </span>
        </div>
        <input
          id="rise-deviation-input"
          data-testid="rise-deviation-input"
          type="range"
          min={TREND_DEVIATION_BOUNDS.min}
          max={TREND_DEVIATION_BOUNDS.max}
          step={5}
          value={config.deviationThresholdPercent}
          onChange={(e) => setDeviationThreshold(Number(e.target.value))}
          style={{ width: "100%" }}
        />
      </div>

      <p
        data-testid="trend-trigger-summary"
        style={{
          fontSize: "11px",
          color: themeColors.text.secondary,
          lineHeight: 1.35,
          margin: 0,
        }}
      >
        Draws an expected-trend line above +{riseTrigger} (rise) or -
        {fallTrigger} (fall) mg/dL / 10 min.
      </p>
    </div>
  );
};
