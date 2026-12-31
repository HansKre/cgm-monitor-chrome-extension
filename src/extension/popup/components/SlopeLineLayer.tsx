import React, { useId, useRef } from "react";
import { ZIndexLayer } from "recharts";
import { CHART_STYLES } from "../../config/glucoseConfig";
import { CHART_LAYERS } from "../config/chartLayers";
import { useTheme } from "../contexts/ThemeContext";
import { toSvgPoint, useChartCoordinates } from "../hooks/useChartCoordinates";
import { dragLine } from "../utils/slopeLine";
import type { ChartPoint, SlopeHandle, SlopeLine } from "../utils/slopeLine";
import { SlopeLineHandle } from "./SlopeLineHandle";

type Props = {
  line: SlopeLine;
  onChange: (line: SlopeLine) => void;
};

type DragState = {
  pointerId: number;
  handle: SlopeHandle;
  base: SlopeLine;
  origin: ChartPoint;
};

const HANDLES: SlopeHandle[] = ["start", "move", "end"];

const midpoint = (line: SlopeLine): ChartPoint => ({
  time: (line.start.time + line.end.time) / 2,
  mgDl: (line.start.mgDl + line.end.mgDl) / 2,
});

/** Dashed ruler line with start/end/move handles, clipped to the plot area. */
export const SlopeLineLayer: React.FC<Props> = ({ line, onChange }) => {
  const { plotArea, toPixel, toData } = useChartCoordinates();
  const { themeColors } = useTheme();
  const clipId = useId();
  const dragRef = useRef<DragState | null>(null);

  const dataAt = (
    event: React.PointerEvent<SVGGElement>,
  ): ChartPoint | null => {
    const pixel = toSvgPoint(event.currentTarget, event.clientX, event.clientY);
    return pixel ? toData(pixel) : null;
  };

  const handlePointerDown = (
    handle: SlopeHandle,
    event: React.PointerEvent<SVGGElement>,
  ) => {
    event.preventDefault();
    const origin = dataAt(event);
    if (!origin) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      handle,
      base: line,
      origin,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<SVGGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = dataAt(event);
    if (!current) return;
    const next = dragLine(drag.base, drag.handle, {
      time: current.time - drag.origin.time,
      mgDl: current.mgDl - drag.origin.mgDl,
    });
    if (next) onChange(next);
  };

  const start = toPixel(line.start);
  const end = toPixel(line.end);
  const middle = toPixel(midpoint(line));
  if (!plotArea || !start || !end || !middle) return null;

  const positions = { start, end, move: middle };
  const color = themeColors.interactive.primary;
  const { strokeDasharray, strokeWidth } = CHART_STYLES.slopeLine;

  return (
    <ZIndexLayer zIndex={CHART_LAYERS.slopeLine}>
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
        data-testid="slope-line-layer"
        clipPath={`url(#${clipId})`}
        onPointerMove={handlePointerMove}
        onPointerUp={() => (dragRef.current = null)}
        onPointerCancel={() => (dragRef.current = null)}
      >
        <line
          data-testid="slope-line"
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray}
          strokeLinecap="round"
          pointerEvents="none"
        />
        {HANDLES.map((handle) => (
          <SlopeLineHandle
            key={handle}
            handle={handle}
            position={positions[handle]}
            color={color}
            fill={themeColors.background.primary}
            onPointerDown={handlePointerDown}
          />
        ))}
      </g>
    </ZIndexLayer>
  );
};
