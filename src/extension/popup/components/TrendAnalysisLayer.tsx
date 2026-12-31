import React, { useId } from "react";
import { ZIndexLayer } from "recharts";
import { CHART_STYLES } from "../../config/glucoseConfig";
import { CHART_LAYERS } from "../config/chartLayers";
import { useTheme } from "../contexts/ThemeContext";
import { useChartCoordinates } from "../hooks/useChartCoordinates";
import { layoutReferenceBadges } from "../utils/trendDetection";
import type {
  ReferenceBadgeCandidate,
  TrendAnalysis,
} from "../utils/trendDetection";

type Props = {
  trends: TrendAnalysis[];
};

const PILL_HEIGHT = 20;
const PILL_PADDING_X = 6;
const AVG_CHAR_WIDTH = 6.0;

/** Renders all visible detected trend lines and collision-free expected-baseline pills. */
export const TrendAnalysisLayer: React.FC<Props> = ({ trends }) => {
  const { plotArea, toPixel } = useChartCoordinates();
  const { resolvedTheme, themeColors } = useTheme();
  const clipId = useId();

  if (!plotArea || trends.length === 0) return null;

  const measuredColor = resolvedTheme === "dark" ? "#a78bfa" : "#8b5cf6";
  const referenceColor = resolvedTheme === "dark" ? "#22d3ee" : "#0891b2";
  const {
    measuredStrokeDasharray,
    referenceStrokeDasharray,
    strokeWidth,
    endpointRadius,
  } = CHART_STYLES.riseAnalysis;

  const badgeCandidates: ReferenceBadgeCandidate[] = [];
  const badgeMeta = new Map<
    string,
    { label: string; width: number; height: number }
  >();

  for (const trend of trends) {
    if (!trend.referenceLine || trend.estimatedEndMgDl === null) continue;
    const endPx = toPixel(trend.referenceLine.end);
    if (!endPx) continue;
    const label = `~${Math.round(trend.estimatedEndMgDl)} mg/dL`;
    const width = Math.ceil(label.length * AVG_CHAR_WIDTH) + PILL_PADDING_X * 2;
    badgeCandidates.push({
      id: trend.id,
      endpoint: endPx,
      direction: trend.direction,
      size: { width, height: PILL_HEIGHT },
    });
    badgeMeta.set(trend.id, { label, width, height: PILL_HEIGHT });
  }

  const placedBadges = layoutReferenceBadges(badgeCandidates, plotArea);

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
      <g pointerEvents="none">
        {placedBadges.map((badge) => {
          const meta = badgeMeta.get(badge.id);
          if (!meta) return null;
          return (
            <g
              key={badge.id}
              data-testid="trend-reference-callout"
              style={{ filter: "drop-shadow(0 1px 3px rgba(0, 0, 0, 0.2))" }}
            >
              <rect
                x={badge.x}
                y={badge.y}
                width={meta.width}
                height={meta.height}
                rx={5}
                ry={5}
                fill={themeColors.background.primary}
                stroke={referenceColor}
                strokeWidth={1}
                strokeOpacity={0.6}
              />
              <text
                x={badge.x + meta.width / 2}
                y={badge.y + meta.height / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={10.5}
                fontWeight={700}
                fill={referenceColor}
                fontFamily={CHART_STYLES.axis.fontFamily}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {meta.label}
              </text>
            </g>
          );
        })}
      </g>
    </ZIndexLayer>
  );
};
