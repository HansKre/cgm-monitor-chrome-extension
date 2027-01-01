import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { formatTrendThresholdLabel } from "../utils/trendDetection";

/** Footnote with the detection thresholds, so a missing trend reads as "below threshold". */
export const TrendThresholdLegend: React.FC = () => {
  const { themeColors } = useTheme();
  return (
    <div
      data-testid="trend-threshold-legend"
      style={{
        padding: "0 10px",
        marginBottom: "6px",
        fontSize: "10.5px",
        color: themeColors.text.secondary,
      }}
    >
      {formatTrendThresholdLabel()}
    </div>
  );
};
