import React, { useLayoutEffect, useRef, useState } from "react";
import { CHART_STYLES, getGlucoseColor } from "../../config/glucoseConfig";
import { formatTime24h } from "../../utils/formatTime";
import { useTheme } from "../contexts/ThemeContext";
import type { PixelPoint } from "../hooks/useChartCoordinates";
import {
  computeCalloutPosition,
  getOrderedEndpoints,
} from "../utils/slopeLine";
import type { CalloutBounds, SlopeHandle, SlopeLine } from "../utils/slopeLine";

type Props = {
  handle: SlopeHandle;
  line: SlopeLine;
  position: PixelPoint;
  bounds: CalloutBounds;
};

const PILL_HEIGHT = 24;
const PILL_PADDING_X = 8;
const AVG_CHAR_WIDTH = 6.4;

const estimateWidth = (label: string): number =>
  Math.ceil(label.length * AVG_CHAR_WIDTH);

/**
 * Floating SVG readout shown while dragging a slope line handle.
 * Rendered outside the plot clip path; `chart-interactive` excludes it from PNG export.
 */
export const SlopeDragCallout: React.FC<Props> = ({
  handle,
  line,
  position,
  bounds,
}) => {
  const { themeColors } = useTheme();
  const textRef = useRef<SVGTextElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);

  let labelForMeasure: string;
  let content: React.ReactNode;

  if (handle === "move") {
    const { earlier, later } = getOrderedEndpoints(line);
    const earlierVal = Math.round(earlier.mgDl);
    const laterVal = Math.round(later.mgDl);
    labelForMeasure = `${earlierVal} → ${laterVal} mg/dL`;
    content = (
      <>
        <tspan fill={getGlucoseColor(earlierVal)} fontWeight={700}>
          {earlierVal}
        </tspan>
        <tspan fill={themeColors.text.secondary}> → </tspan>
        <tspan fill={getGlucoseColor(laterVal)} fontWeight={700}>
          {laterVal}
        </tspan>
        <tspan fill={themeColors.text.secondary}> mg/dL</tspan>
      </>
    );
  } else {
    const point = handle === "start" ? line.start : line.end;
    const rounded = Math.round(point.mgDl);
    const timeLabel = formatTime24h(new Date(point.time));
    labelForMeasure = `${rounded} mg/dL · ${timeLabel}`;
    content = (
      <>
        <tspan fill={getGlucoseColor(rounded)} fontWeight={700}>
          {rounded} mg/dL
        </tspan>
        <tspan fill={themeColors.text.secondary}> · {timeLabel}</tspan>
      </>
    );
  }

  useLayoutEffect(() => {
    if (!textRef.current) return;
    const bboxWidth = textRef.current.getBBox().width;
    if (bboxWidth > 0) {
      setMeasuredWidth(Math.ceil(bboxWidth));
    }
  }, [labelForMeasure]);

  const textWidth = measuredWidth ?? estimateWidth(labelForMeasure);
  const pillWidth = textWidth + PILL_PADDING_X * 2;
  const { x, y } = computeCalloutPosition(
    position,
    { width: pillWidth, height: PILL_HEIGHT },
    bounds,
  );

  return (
    <g
      data-testid="slope-drag-callout"
      className="chart-interactive"
      pointerEvents="none"
      style={{ filter: "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.22))" }}
    >
      <rect
        x={x}
        y={y}
        width={pillWidth}
        height={PILL_HEIGHT}
        rx={6}
        ry={6}
        fill={themeColors.background.primary}
        stroke={themeColors.border.primary}
        strokeWidth={1}
      />
      <text
        ref={textRef}
        x={x + pillWidth / 2}
        y={y + PILL_HEIGHT / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={11.5}
        fontFamily={CHART_STYLES.axis.fontFamily}
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {content}
      </text>
    </g>
  );
};
