import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { ZIndexLayer } from "recharts";
import { CHART_STYLES } from "../../config/glucoseConfig";
import { CHART_LAYERS } from "../config/chartLayers";
import { useTheme } from "../contexts/ThemeContext";
import { useChartCoordinates } from "../hooks/useChartCoordinates";
import { computeReferenceBadgePosition } from "../utils/riseDetection";
import type { RiseAnalysis } from "../utils/riseDetection";

type Props = {
  analysis: RiseAnalysis;
};

const PILL_HEIGHT = 20;
const PILL_PADDING_X = 6;
const AVG_CHAR_WIDTH = 6.0;

/** Automatic dashed trend line for the detected rise plus optional expected baseline. */
export const RiseAnalysisLayer: React.FC<Props> = ({ analysis }) => {
  const { plotArea, toPixel } = useChartCoordinates();
  const { resolvedTheme, themeColors } = useTheme();
  const clipId = useId();
  const textRef = useRef<SVGTextElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);

  const label =
    analysis.estimatedEndMgDl !== null
      ? `~${Math.round(analysis.estimatedEndMgDl)} mg/dL`
      : null;

  useLayoutEffect(() => {
    if (!textRef.current || !label) return;
    const width = textRef.current.getBBox().width;
    if (width > 0) setMeasuredWidth(Math.ceil(width));
  }, [label]);

  const mStart = toPixel(analysis.measuredLine.start);
  const mEnd = toPixel(analysis.measuredLine.end);
  if (!plotArea || !mStart || !mEnd) return null;

  const rStart = analysis.referenceLine
    ? toPixel(analysis.referenceLine.start)
    : null;
  const rEnd = analysis.referenceLine
    ? toPixel(analysis.referenceLine.end)
    : null;

  const measuredColor = resolvedTheme === "dark" ? "#a78bfa" : "#8b5cf6";
  const referenceColor = resolvedTheme === "dark" ? "#22d3ee" : "#0891b2";
  const {
    measuredStrokeDasharray,
    referenceStrokeDasharray,
    strokeWidth,
    endpointRadius,
  } = CHART_STYLES.riseAnalysis;

  const textWidth =
    measuredWidth ?? (label ? Math.ceil(label.length * AVG_CHAR_WIDTH) : 0);
  const pillWidth = textWidth + PILL_PADDING_X * 2;
  const badgePos =
    rEnd && label
      ? computeReferenceBadgePosition(
          rEnd,
          { width: pillWidth, height: PILL_HEIGHT },
          plotArea,
        )
      : null;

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
        data-testid="rise-analysis-layer"
        clipPath={`url(#${clipId})`}
        pointerEvents="none"
      >
        <line
          data-testid="rise-measured-line"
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
              data-testid="rise-reference-line"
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
              data-testid="rise-reference-dot"
              cx={rEnd.x}
              cy={rEnd.y}
              r={endpointRadius}
              fill={referenceColor}
            />
          </>
        )}
      </g>
      {badgePos && label && (
        <g
          data-testid="rise-reference-callout"
          pointerEvents="none"
          style={{ filter: "drop-shadow(0 1px 3px rgba(0, 0, 0, 0.2))" }}
        >
          <rect
            x={badgePos.x}
            y={badgePos.y}
            width={pillWidth}
            height={PILL_HEIGHT}
            rx={5}
            ry={5}
            fill={themeColors.background.primary}
            stroke={referenceColor}
            strokeWidth={1}
            strokeOpacity={0.6}
          />
          <text
            ref={textRef}
            x={badgePos.x + pillWidth / 2}
            y={badgePos.y + PILL_HEIGHT / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={10.5}
            fontWeight={700}
            fill={referenceColor}
            fontFamily={CHART_STYLES.axis.fontFamily}
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {label}
          </text>
        </g>
      )}
    </ZIndexLayer>
  );
};
