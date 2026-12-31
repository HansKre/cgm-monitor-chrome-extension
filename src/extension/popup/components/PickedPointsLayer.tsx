import React from "react";
import { ZIndexLayer } from "recharts";
import { CHART_STYLES } from "../../config/glucoseConfig";
import { CHART_LAYERS } from "../config/chartLayers";
import { useTheme } from "../contexts/ThemeContext";
import { useChartCoordinates } from "../hooks/useChartCoordinates";
import type { ChartPoint } from "../utils/slopeLine";

type Props = {
  points: ChartPoint[];
};

/** Markers for readings picked as fit endpoints; hidden in the PNG export. */
export const PickedPointsLayer: React.FC<Props> = ({ points }) => {
  const { toPixel } = useChartCoordinates();
  const { themeColors } = useTheme();

  return (
    <ZIndexLayer zIndex={CHART_LAYERS.slopeLine}>
      <g
        data-testid="picked-points-layer"
        className="chart-interactive"
        pointerEvents="none"
      >
        {points.map((point) => {
          const pixel = toPixel(point);
          return (
            pixel && (
              <circle
                key={point.time}
                data-testid="picked-point"
                cx={pixel.x}
                cy={pixel.y}
                r={CHART_STYLES.slopeLine.pickedPointRadius}
                fill={themeColors.interactive.primary}
                stroke={themeColors.background.primary}
                strokeWidth={2}
              />
            )
          );
        })}
      </g>
    </ZIndexLayer>
  );
};
