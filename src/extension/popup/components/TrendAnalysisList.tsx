import React from "react";
import { getTrendColors } from "../config/trendColors";
import { useTheme } from "../contexts/ThemeContext";
import type { TrendAnalysis } from "../utils/trendDetection";
import { TrendAnalysisRow } from "./TrendAnalysisRow";

type Props = {
  trends: TrendAnalysis[];
};

/** Compact list below the chart: one row per visible rise or fall, newest first. */
export const TrendAnalysisList: React.FC<Props> = ({ trends }) => {
  const { resolvedTheme, themeColors } = useTheme();
  if (trends.length === 0) return null;

  return (
    <div
      data-testid="trend-analysis-list"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "2px",
        padding: "5px 10px",
        marginBottom: "6px",
        borderRadius: "8px",
        background: `${getTrendColors(resolvedTheme).measured}18`,
        fontSize: "11.5px",
        color: themeColors.text.primary,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {[...trends].reverse().map((trend) => (
        <TrendAnalysisRow key={trend.id} trend={trend} />
      ))}
    </div>
  );
};
