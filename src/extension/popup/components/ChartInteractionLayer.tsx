import React, { useEffect, useRef, useState } from "react";
import { ZIndexLayer } from "recharts";
import { CHART_ZOOM } from "../../config/glucoseConfig";
import { CHART_LAYERS } from "../config/chartLayers";
import { toSvgPoint, useChartCoordinates } from "../hooks/useChartCoordinates";

/** Pointer travel (px) below which a press counts as a tap, not a pan. */
const TAP_TOLERANCE_PX = 4;

type Props = {
  onZoom: (factor: number, anchorTime: number) => void;
  /** Shifts the window by `deltaMs` (positive = later). */
  onScroll: (deltaMs: number) => void;
  onTap?: (time: number) => void;
};

type DragState = {
  pointerId: number;
  startX: number;
  lastX: number;
  moved: boolean;
};

/**
 * Transparent surface over the plot area: wheel zooms around the cursor,
 * horizontal wheel and drag pan, a tap reports the tapped time.
 * Rendered inside the Recharts chart; tooltip events still bubble through.
 */
export const ChartInteractionLayer: React.FC<Props> = ({
  onZoom,
  onScroll,
  onTap,
}) => {
  const { plotArea, toData } = useChartCoordinates();
  // State, not a ref: ZIndexLayer portals the rect in after the first render
  const [rect, setRect] = useState<SVGRectElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const timeAt = (clientX: number, clientY: number): number | null => {
    const pixel = rect ? toSvgPoint(rect, clientX, clientY) : null;
    return pixel ? (toData(pixel)?.time ?? null) : null;
  };

  const msPerPixel = (): number => {
    if (!plotArea || plotArea.width <= 0) return 0;
    const left = toData({ x: plotArea.x, y: plotArea.y });
    const right = toData({ x: plotArea.x + plotArea.width, y: plotArea.y });
    return left && right ? (right.time - left.time) / plotArea.width : 0;
  };

  // Native listener: React's onWheel is passive and cannot prevent page scroll
  useEffect(() => {
    if (!rect) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        onScroll(event.deltaX * msPerPixel());
        return;
      }
      const anchor = timeAt(event.clientX, event.clientY);
      if (anchor !== null) {
        onZoom(Math.exp(-event.deltaY * CHART_ZOOM.wheelSensitivity), anchor);
      }
    };
    rect.addEventListener("wheel", handleWheel, { passive: false });
    return () => rect.removeEventListener("wheel", handleWheel);
  });

  const handlePointerDown = (event: React.PointerEvent<SVGRectElement>) => {
    // Keeps the click from focusing the chart (focus ring around the plot)
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      moved: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<SVGRectElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientX - drag.startX) < TAP_TOLERANCE_PX)
      return;
    drag.moved = true;
    onScroll((drag.lastX - event.clientX) * msPerPixel());
    drag.lastX = event.clientX;
  };

  const handlePointerUp = (event: React.PointerEvent<SVGRectElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved || !onTap) return;
    const time = timeAt(event.clientX, event.clientY);
    if (time !== null) onTap(time);
  };

  if (!plotArea) return null;

  return (
    <ZIndexLayer zIndex={CHART_LAYERS.interaction}>
      <rect
        ref={setRect}
        data-testid="chart-interaction-layer"
        className="chart-interactive"
        x={plotArea.x}
        y={plotArea.y}
        width={plotArea.width}
        height={plotArea.height}
        fill="transparent"
        style={{
          cursor: onTap ? "crosshair" : "grab",
          touchAction: "none",
          outline: "none",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => (dragRef.current = null)}
      />
    </ZIndexLayer>
  );
};
