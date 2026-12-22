import React from "react";
import { ReferenceLine, ReferenceArea } from "recharts";
import type { GlucoseData } from "../../../types";
import {
  CHART_STYLES,
  GLUCOSE_COLORS,
  TIR_RANGE,
} from "../../config/glucoseConfig";
import { formatTime24h } from "../../utils/formatTime";
import { useTheme } from "../contexts/ThemeContext";
import { getThemeAwareChartStyles } from "../config/themeConfig";
import { getMeasurementTimestampMs } from "../../utils/timestampUtils";

type Props = {
  data: GlucoseData[];
};

export const ReferenceElements: React.FC<Props> = ({ data }) => {
  const { resolvedTheme } = useTheme();
  const themeChartStyles = getThemeAwareChartStyles(resolvedTheme);

  const lastDataPoint = data[data.length - 1];
  const lastPointMs = lastDataPoint
    ? getMeasurementTimestampMs(lastDataPoint)
    : Date.now();
  const referenceValues = [350, 300, 250, 200, 150, 100, 50];

  return (
    <>
      {/* Reference lines at specified values */}
      {referenceValues.map((value) => (
        <ReferenceLine
          key={value}
          y={value}
          stroke={themeChartStyles.axis.stroke}
          strokeDasharray={CHART_STYLES.referenceLine.strokeDasharray}
          strokeWidth={CHART_STYLES.referenceLine.strokeWidth}
          strokeOpacity={CHART_STYLES.referenceLine.strokeOpacity}
        />
      ))}

      {/* Reference area between 70 and 180 */}
      <ReferenceArea
        y1={TIR_RANGE.min}
        y2={TIR_RANGE.max}
        fill={GLUCOSE_COLORS.NORMAL}
        fillOpacity={0.1}
        ifOverflow="hidden"
      />

      {/* Vertical line separating actual from projected data */}
      <ReferenceLine
        x={formatTime24h(
          new Date(Number.isFinite(lastPointMs) ? lastPointMs : Date.now()),
        )}
        stroke={themeChartStyles.separatorLine.color}
        strokeDasharray={CHART_STYLES.separatorLine.strokeDasharray}
        strokeWidth={CHART_STYLES.separatorLine.strokeWidth}
        strokeOpacity={CHART_STYLES.separatorLine.strokeOpacity}
      />
    </>
  );
};
