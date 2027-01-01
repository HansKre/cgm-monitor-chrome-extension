import React from "react";
import { formatTime24h } from "../../utils/formatTime";
import { getTrendColors } from "../config/trendColors";
import { useTheme } from "../contexts/ThemeContext";
import { formatRate } from "../utils/slopeLine";
import type { TrendAnalysis } from "../utils/trendDetection";

type Props = {
  trend: TrendAnalysis;
};

/** `14:05–14:40  ↗ +18 mg/dL/10m  ~185 mg/dL`; the estimate only appears for an overshoot. */
export const TrendAnalysisRow: React.FC<Props> = ({ trend }) => {
  const { resolvedTheme, themeColors } = useTheme();
  const colors = getTrendColors(resolvedTheme);
  const arrow = trend.direction === "rising" ? "↗" : "↘";
  const rate = formatRate(trend.measuredLine, 10) ?? "–";
  const timeRange = `${formatTime24h(new Date(trend.start.time))}–${formatTime24h(new Date(trend.end.time))}`;

  return (
    <div
      data-testid="trend-analysis-row"
      style={{ display: "flex", alignItems: "center", gap: "8px" }}
    >
      <span style={{ color: themeColors.text.secondary, fontSize: "10.5px" }}>
        {timeRange}
      </span>
      <span style={{ color: colors.measured, fontWeight: 700 }}>
        {arrow} {rate} mg/dL/10m
      </span>
      {trend.isOvershoot && trend.estimatedEndMgDl !== null && (
        <span
          data-testid="trend-analysis-estimate"
          style={{
            marginLeft: "auto",
            color: colors.reference,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          ~{Math.round(trend.estimatedEndMgDl)} mg/dL
        </span>
      )}
    </div>
  );
};
