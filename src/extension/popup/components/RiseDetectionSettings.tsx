import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useRiseSettings } from "../hooks/useRiseSettings";
import {
  DEFAULT_RISE_CONFIG,
  RISE_BASELINE_BOUNDS,
  RISE_DEVIATION_BOUNDS,
  getOvershootTriggerRate,
} from "../utils/riseDetection";

/** Settings card for the expected rise rate and overshoot threshold. */
export const RiseDetectionSettings: React.FC = () => {
  const { themeColors } = useTheme();
  const { config, setBaselineRate, setDeviationThreshold, resetDefaults } =
    useRiseSettings();
  const triggerRate = getOvershootTriggerRate(config).toFixed(1);
  const isDefault =
    config.baselineRatePer10Min === DEFAULT_RISE_CONFIG.baselineRatePer10Min &&
    config.deviationThresholdPercent ===
      DEFAULT_RISE_CONFIG.deviationThresholdPercent;

  return (
    <div
      data-testid="rise-detection-settings"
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
          Rise Detection
        </span>
        {!isDefault && (
          <button
            data-testid="rise-settings-reset"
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
          <label htmlFor="rise-baseline-input">Expected Rate</label>
          <span
            data-testid="rise-baseline-value"
            style={{
              color: themeColors.text.primary,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {config.baselineRatePer10Min} mg/dL / 10 min
          </span>
        </div>
        <input
          id="rise-baseline-input"
          data-testid="rise-baseline-input"
          type="range"
          min={RISE_BASELINE_BOUNDS.min}
          max={RISE_BASELINE_BOUNDS.max}
          step={1}
          value={config.baselineRatePer10Min}
          onChange={(e) => setBaselineRate(Number(e.target.value))}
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
          min={RISE_DEVIATION_BOUNDS.min}
          max={RISE_DEVIATION_BOUNDS.max}
          step={5}
          value={config.deviationThresholdPercent}
          onChange={(e) => setDeviationThreshold(Number(e.target.value))}
          style={{ width: "100%" }}
        />
      </div>

      <p
        data-testid="rise-trigger-summary"
        style={{
          fontSize: "11px",
          color: themeColors.text.secondary,
          lineHeight: 1.35,
          margin: 0,
        }}
      >
        Draws a second expected-trend line when a sustained rise (≥ 15 min)
        exceeds {triggerRate} mg/dL / 10 min.
      </p>
    </div>
  );
};
