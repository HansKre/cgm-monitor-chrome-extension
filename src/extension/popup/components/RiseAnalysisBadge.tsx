import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { formatRate } from "../utils/slopeLine";
import type { RiseAnalysis } from "../utils/riseDetection";

type Props = {
  analysis: RiseAnalysis;
};

/** Compact summary banner below the chart describing the detected rise. */
export const RiseAnalysisBadge: React.FC<Props> = ({ analysis }) => {
  const { resolvedTheme, themeColors } = useTheme();
  const measuredColor = resolvedTheme === "dark" ? "#a78bfa" : "#7c3aed";
  const referenceColor = resolvedTheme === "dark" ? "#22d3ee" : "#0891b2";
  const measuredRate = formatRate(analysis.measuredLine, 10) ?? "–";
  const durationMinutes = Math.round(
    (analysis.peak.time - analysis.trough.time) / 60_000,
  );
  const deviationLabel = `+${Math.round(analysis.deviationPercent)}%`;

  return (
    <div
      data-testid="rise-analysis-badge"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "5px 10px",
        marginBottom: "6px",
        borderRadius: "8px",
        background: `${measuredColor}18`,
        fontSize: "11.5px",
        color: themeColors.text.primary,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {analysis.isOvershoot && analysis.estimatedEndMgDl !== null ? (
        <>
          <span style={{ color: measuredColor, fontWeight: 700 }}>
            {measuredRate}
          </span>
          <span
            style={{ color: themeColors.text.secondary, fontSize: "10.5px" }}
          >
            vs {analysis.config.baselineRatePer10Min} mg/dL/10m (
            {deviationLabel})
          </span>
          <span
            data-testid="rise-analysis-estimate"
            style={{
              marginLeft: "auto",
              color: referenceColor,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            {analysis.isOngoing ? "Est." : "Est. peak"} ~
            {Math.round(analysis.estimatedEndMgDl)} mg/dL
          </span>
        </>
      ) : (
        <>
          <span style={{ color: measuredColor, fontWeight: 600 }}>
            Rise {measuredRate} mg/dL/10m
          </span>
          <span
            style={{
              marginLeft: "auto",
              color: themeColors.text.secondary,
              fontSize: "10.5px",
            }}
          >
            over {durationMinutes} min
          </span>
        </>
      )}
    </div>
  );
};
