import React from "react";
import { ReferenceLine, ReferenceArea } from "recharts";
import type { GlucoseData } from "../../../types";
import { CHART_STYLES } from "../config/glucoseConfig";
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
        y1={70}
        y2={180}
        fill="#4caf50"
        fillOpacity={0.1}
        ifOverflow="hidden"
      />

      {/* Vertical line separating actual from projected data */}
      <ReferenceLine
        x={new Date(
          Number.isFinite(lastPointMs) ? lastPointMs : Date.now(),
        ).toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })}
        stroke={themeChartStyles.separatorLine.color}
        strokeDasharray={CHART_STYLES.separatorLine.strokeDasharray}
        strokeWidth={CHART_STYLES.separatorLine.strokeWidth}
        strokeOpacity={CHART_STYLES.separatorLine.strokeOpacity}
      />
    </>
  );
};
