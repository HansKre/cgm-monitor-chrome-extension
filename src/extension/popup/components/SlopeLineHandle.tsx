import React from "react";
import { CHART_STYLES } from "../../config/glucoseConfig";
import type { PixelPoint } from "../hooks/useChartCoordinates";
import type { SlopeHandle } from "../utils/slopeLine";

type Props = {
  handle: SlopeHandle;
  position: PixelPoint;
  color: string;
  fill: string;
  isDragging?: boolean;
  onPointerDown: (
    handle: SlopeHandle,
    event: React.PointerEvent<SVGGElement>,
  ) => void;
};

const LABELS: Record<SlopeHandle, string> = {
  start: "Drag line start",
  end: "Drag line end",
  move: "Move line",
};

/** Draggable knob; `chart-interactive` keeps it out of the PNG export. */
export const SlopeLineHandle: React.FC<Props> = ({
  handle,
  position,
  color,
  fill,
  isDragging = false,
  onPointerDown,
}) => {
  const { handleRadius, handleHitRadius } = CHART_STYLES.slopeLine;

  return (
    <g
      data-testid={`slope-line-handle-${handle}`}
      className="chart-interactive"
      aria-label={LABELS[handle]}
      style={{ cursor: handle === "move" ? "move" : "ew-resize" }}
      onPointerDown={(event) => onPointerDown(handle, event)}
    >
      <circle
        cx={position.x}
        cy={position.y}
        r={handleHitRadius}
        fill="transparent"
      />
      {isDragging && (
        <circle
          cx={position.x}
          cy={position.y}
          r={handleRadius + 4}
          fill={color}
          fillOpacity={0.2}
          pointerEvents="none"
        />
      )}
      <circle
        cx={position.x}
        cy={position.y}
        r={handle === "move" ? handleRadius - 1 : handleRadius}
        fill={handle === "move" ? color : fill}
        stroke={color}
        strokeWidth={2}
      />
    </g>
  );
};
