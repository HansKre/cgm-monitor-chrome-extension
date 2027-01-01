import React, { useId } from "react";
import { ZIndexLayer } from "recharts";
import { CHART_STYLES } from "../../config/glucoseConfig";
import { CHART_LAYERS } from "../config/chartLayers";
import { useTheme } from "../contexts/ThemeContext";
import { useChartCoordinates } from "../hooks/useChartCoordinates";
import { getTrendColors } from "../config/trendColors";
import type { TrendAnalysis } from "../utils/trendDetection";

type Props = {
  trends: TrendAnalysis[];
};

/** Renders all visible detected trend lines and expected-baseline lines. */
export const TrendAnalysisLayer: React.FC<Props> = ({ trends }) => {
  const { plotArea, toPixel } = useChartCoordinates();
  const { resolvedTheme } = useTheme();
  const clipId = useId();

  if (!plotArea || trends.length === 0) return null;

  const { measured: measuredColor, reference: referenceColor } =
    getTrendColors(resolvedTheme);
  const {
    measuredStrokeDasharray,
    referenceStrokeDasharray,
    strokeWidth,
    endpointRadius,
  } = CHART_STYLES.riseAnalysis;

  return (
    <ZIndexLayer zIndex={CHART_LAYERS.riseAnalysis}>
      <defs>
        <clipPath id={clipId}>
          <rect
            x={plotArea.x}
            y={plotArea.y}
            width={plotArea.width}
            height={plotArea.height}
          />
        </clipPath>
      </defs>
      <g
        data-testid="trend-analysis-layer"
        clipPath={`url(#${clipId})`}
        pointerEvents="none"
      >
        {trends.map((trend) => {
          const mStart = toPixel(trend.measuredLine.start);
          const mEnd = toPixel(trend.measuredLine.end);
          if (!mStart || !mEnd) return null;
          const rStart = trend.referenceLine
            ? toPixel(trend.referenceLine.start)
            : null;
          const rEnd = trend.referenceLine
            ? toPixel(trend.referenceLine.end)
            : null;

          return (
            <g key={trend.id} data-testid={`trend-item-${trend.direction}`}>
              <line
                data-testid="trend-measured-line"
                x1={mStart.x}
                y1={mStart.y}
                x2={mEnd.x}
                y2={mEnd.y}
                stroke={measuredColor}
                strokeWidth={strokeWidth}
                strokeDasharray={measuredStrokeDasharray}
                strokeLinecap="round"
              />
              {rStart && rEnd && (
                <>
                  <line
                    data-testid="trend-reference-line"
                    x1={rStart.x}
                    y1={rStart.y}
                    x2={rEnd.x}
                    y2={rEnd.y}
                    stroke={referenceColor}
                    strokeWidth={strokeWidth}
                    strokeDasharray={referenceStrokeDasharray}
                    strokeLinecap="round"
                  />
                  <circle
                    data-testid="trend-reference-dot"
                    cx={rEnd.x}
                    cy={rEnd.y}
                    r={endpointRadius}
                    fill={referenceColor}
                  />
                </>
              )}
            </g>
          );
        })}
      </g>
    </ZIndexLayer>
  );
};
