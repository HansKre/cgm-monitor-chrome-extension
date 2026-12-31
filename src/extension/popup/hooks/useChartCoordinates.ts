import { useCallback } from "react";
import {
  usePlotArea,
  useXAxisInverseScale,
  useXAxisScale,
  useYAxisInverseScale,
  useYAxisScale,
} from "recharts";
import type { ChartPoint } from "../utils/slopeLine";

export type PixelPoint = { x: number; y: number };

/** Pointer position in the coordinate space of the chart's SVG. */
export const toSvgPoint = (
  element: SVGGraphicsElement,
  clientX: number,
  clientY: number,
): PixelPoint | null => {
  const matrix = element.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(clientX, clientY).matrixTransform(
    matrix.inverse(),
  );
  return { x: point.x, y: point.y };
};

/** Inverse scales return numbers, or Dates for the time-scaled x-axis. */
const toNumber = (value: unknown): number | null => {
  if (value instanceof Date) return value.getTime();
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

/**
 * Converts between chart data space (time, mg/dL) and SVG pixels.
 * Must be used inside a Recharts chart.
 */
export const useChartCoordinates = () => {
  const plotArea = usePlotArea();
  const xScale = useXAxisScale();
  const yScale = useYAxisScale();
  const xInverse = useXAxisInverseScale();
  const yInverse = useYAxisInverseScale();

  const toPixel = useCallback(
    (point: ChartPoint): PixelPoint | null => {
      const x = xScale?.(point.time);
      const y = yScale?.(point.mgDl);
      return x === undefined || y === undefined ? null : { x, y };
    },
    [xScale, yScale],
  );

  const toData = useCallback(
    (pixel: PixelPoint): ChartPoint | null => {
      const time = toNumber(xInverse?.(pixel.x));
      const mgDl = toNumber(yInverse?.(pixel.y));
      return time === null || mgDl === null ? null : { time, mgDl };
    },
    [xInverse, yInverse],
  );

  return { plotArea, toPixel, toData };
};
