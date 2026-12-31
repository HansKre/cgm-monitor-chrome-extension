import type { TimeRange } from "./chartZoom";
import { linearRegression } from "./linearRegression";

const MINUTE_MS = 60 * 1000;

/** A point in chart data space: epoch ms and mg/dL. */
export type ChartPoint = { time: number; mgDl: number };

/**
 * Straight ruler line laid onto the chart. Endpoints live in data space,
 * so the derived rate of change is independent of zoom and scroll.
 */
export type SlopeLine = { start: ChartPoint; end: ChartPoint };

export type SlopeHandle = "start" | "end" | "move";

/** Endpoints closer than this in time would make the rate meaningless. */
export const MIN_SLOPE_SPAN_MS = MINUTE_MS;
/** Share of the visible window the line covers when first placed. */
const INITIAL_WINDOW_FRACTION = 0.3;

export const getLineDuration = (line: SlopeLine): number =>
  Math.abs(line.end.time - line.start.time);

/** Change in mg/dL per minute (positive = rising); null for too short lines. */
export const getRatePerMinute = (line: SlopeLine): number | null => {
  if (getLineDuration(line) < MIN_SLOPE_SPAN_MS) return null;
  const minutes = (line.end.time - line.start.time) / MINUTE_MS;
  return (line.end.mgDl - line.start.mgDl) / minutes;
};

/** Signed rate over `minutes`, e.g. "+2.4" per minute or "-24" per 10 minutes. */
export const formatRate = (line: SlopeLine, minutes: number): string | null => {
  const perMinute = getRatePerMinute(line);
  if (perMinute === null) return null;
  const value = perMinute * minutes;
  const decimals = Math.max(
    0,
    1 - Math.round(Math.log10(Math.max(minutes, 1))),
  );
  const rounded = Math.abs(value).toFixed(decimals);
  const sign = Number(rounded) === 0 ? "±" : value > 0 ? "+" : "-";
  return sign + rounded;
};

const sortByTime = (readings: ChartPoint[]): ChartPoint[] =>
  [...readings].sort((a, b) => a.time - b.time);

/** Linearly interpolated mg/dL at `time`, clamped to the first/last reading. */
export const interpolateValue = (
  time: number,
  readings: ChartPoint[],
): number | null => {
  const sorted = sortByTime(readings);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return null;
  if (time <= first.time) return first.mgDl;
  if (time >= last.time) return last.mgDl;

  const upperIndex = sorted.findIndex((r) => r.time >= time);
  const lower = sorted[upperIndex - 1];
  const upper = sorted[upperIndex];
  const span = upper.time - lower.time;
  if (span <= 0) return upper.mgDl;
  return lower.mgDl + ((upper.mgDl - lower.mgDl) * (time - lower.time)) / span;
};

/** The reading closest in time to `time`. */
export const nearestReading = (
  time: number,
  readings: ChartPoint[],
): ChartPoint | null =>
  readings.reduce<ChartPoint | null>(
    (best, r) =>
      best === null || Math.abs(r.time - time) < Math.abs(best.time - time)
        ? r
        : best,
    null,
  );

/** Line across the middle of `window`, with both endpoints on the glucose curve. */
export const placeLine = (
  window: TimeRange,
  readings: ChartPoint[],
): SlopeLine | null => {
  const span = window.end - window.start;
  if (span < MIN_SLOPE_SPAN_MS) return null;
  const center = window.start + span / 2;
  const half = (span * INITIAL_WINDOW_FRACTION) / 2;
  const startValue = interpolateValue(center - half, readings);
  const endValue = interpolateValue(center + half, readings);
  if (startValue === null || endValue === null) return null;
  return {
    start: { time: center - half, mgDl: startValue },
    end: { time: center + half, mgDl: endValue },
  };
};

/**
 * Least-squares line through every reading between `first` and `second`
 * (either order), spanning exactly that interval; null with fewer than two
 * readings or a too short interval.
 */
export const fitLine = (
  first: number,
  second: number,
  readings: ChartPoint[],
): SlopeLine | null => {
  const lower = Math.min(first, second);
  const upper = Math.max(first, second);
  if (upper - lower < MIN_SLOPE_SPAN_MS) return null;
  const samples = readings.filter((r) => r.time >= lower && r.time <= upper);
  if (samples.length < 2) return null;

  const regression = linearRegression(
    samples.map((r) => ({ x: (r.time - lower) / MINUTE_MS, y: r.mgDl })),
  );
  if (!regression) return null;
  const { slope, intercept } = regression;
  return {
    start: { time: lower, mgDl: intercept },
    end: {
      time: upper,
      mgDl: intercept + (slope * (upper - lower)) / MINUTE_MS,
    },
  };
};

const shift = (point: ChartPoint, delta: ChartPoint): ChartPoint => ({
  time: point.time + delta.time,
  mgDl: point.mgDl + delta.mgDl,
});

/** `base` with the dragged handle moved by `delta`; null if the line would collapse. */
export const dragLine = (
  base: SlopeLine,
  handle: SlopeHandle,
  delta: ChartPoint,
): SlopeLine | null => {
  const next: SlopeLine = {
    start: handle === "end" ? base.start : shift(base.start, delta),
    end: handle === "start" ? base.end : shift(base.end, delta),
  };
  return getLineDuration(next) >= MIN_SLOPE_SPAN_MS ? next : null;
};

export type ScreenPoint = { x: number; y: number };
export type CalloutSize = { width: number; height: number };
export type CalloutBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export type CalloutPlacement = {
  x: number;
  y: number;
  side: "above" | "below";
};

const CALLOUT_GAP_ABOVE = 16;
const CALLOUT_GAP_BELOW = 24;
const CALLOUT_EDGE_PADDING = 4;
const CALLOUT_MIN_TOP_Y = 2;

/** Returns the line's endpoints in chronological order (earlier first). */
export const getOrderedEndpoints = (
  line: SlopeLine,
): { earlier: ChartPoint; later: ChartPoint } =>
  line.start.time <= line.end.time
    ? { earlier: line.start, later: line.end }
    : { earlier: line.end, later: line.start };

/** Places a drag callout above the handle, flipping below near the top edge and clamping X. */
export const computeCalloutPosition = (
  handle: ScreenPoint,
  size: CalloutSize,
  bounds: CalloutBounds,
): CalloutPlacement => {
  const aboveY = handle.y - CALLOUT_GAP_ABOVE - size.height;
  const side: "above" | "below" =
    aboveY >= CALLOUT_MIN_TOP_Y ? "above" : "below";
  const maxY = bounds.y + bounds.height - size.height - CALLOUT_EDGE_PADDING;
  const y =
    side === "above" ? aboveY : Math.min(maxY, handle.y + CALLOUT_GAP_BELOW);

  const minX = bounds.x + CALLOUT_EDGE_PADDING;
  const maxX = Math.max(
    minX,
    bounds.x + bounds.width - size.width - CALLOUT_EDGE_PADDING,
  );
  const x = Math.min(maxX, Math.max(minX, handle.x - size.width / 2));

  return { x, y, side };
};
