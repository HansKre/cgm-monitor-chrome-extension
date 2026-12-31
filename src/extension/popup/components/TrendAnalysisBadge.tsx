import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { formatRate } from "../utils/slopeLine";
import type { TrendAnalysis } from "../utils/trendDetection";

type Props = {
  trends: TrendAnalysis[];
};

const formatCountSummary = (trends: TrendAnalysis[]): string => {
  const rises = trends.filter((t) => t.direction === "rising").length;
  const falls = trends.length - rises;
  const parts: string[] = [];
  if (rises > 0) parts.push(`${rises} ${rises === 1 ? "rise" : "rises"}`);
  if (falls > 0) parts.push(`${falls} ${falls === 1 ? "fall" : "falls"}`);
  return `${parts.join(" · ")} in view`;
};

/** Compact banner below the chart highlighting the latest trend plus visible counts. */
export const TrendAnalysisBadge: React.FC<Props> = ({ trends }) => {
  const { resolvedTheme, themeColors } = useTheme();
  const latest = trends[trends.length - 1];
  if (!latest) return null;

  const measuredColor = resolvedTheme === "dark" ? "#a78bfa" : "#7c3aed";
  const referenceColor = resolvedTheme === "dark" ? "#22d3ee" : "#0891b2";
  const isRising = latest.direction === "rising";
  const arrow = isRising ? "↗" : "↘";
  const measuredRate = formatRate(latest.measuredLine, 10) ?? "–";
  const durationMinutes = Math.round(
    (latest.end.time - latest.start.time) / 60_000,
  );
  const deviationLabel = `+${Math.round(latest.deviationPercent)}%`;
  const baselineLabel = `${isRising ? "" : "-"}${latest.baselineRatePer10Min}`;
  const estimatePrefix = latest.isOngoing
    ? "Est."
    : isRising
      ? "Est. peak"
      : "Est. low";

  return (
    <div
      data-testid="trend-analysis-badge"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "2px",
        padding: "5px 10px",
        marginBottom: "6px",
        borderRadius: "8px",
        background: `${measuredColor}18`,
        fontSize: "11.5px",
        color: themeColors.text.primary,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        {latest.isOvershoot && latest.estimatedEndMgDl !== null ? (
          <>
            <span style={{ color: measuredColor, fontWeight: 700 }}>
              {arrow} {measuredRate}
            </span>
            <span
              style={{ color: themeColors.text.secondary, fontSize: "10.5px" }}
            >
              vs {baselineLabel} mg/dL/10m ({deviationLabel})
            </span>
            <span
              data-testid="trend-analysis-estimate"
              style={{
                marginLeft: "auto",
                color: referenceColor,
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
            >
              {estimatePrefix} ~{Math.round(latest.estimatedEndMgDl)} mg/dL
            </span>
          </>
        ) : (
          <>
            <span style={{ color: measuredColor, fontWeight: 600 }}>
              {arrow} {isRising ? "Rise" : "Fall"} {measuredRate} mg/dL/10m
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
      {trends.length > 1 && (
        <span
          data-testid="trend-analysis-count"
          style={{
            fontSize: "10px",
            color: themeColors.text.secondary,
          }}
        >
          {formatCountSummary(trends)}
        </span>
      )}
    </div>
  );
};
