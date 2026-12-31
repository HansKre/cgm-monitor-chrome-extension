import { Y_AXIS_CONFIG } from "../../config/glucoseConfig";
import type { TimeRange } from "./chartZoom";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DEFAULT_Y_DOMAIN: [number, number] = [0, 350];
const DEFAULT_Y_TICKS = [0, 50, 100, 150, 200, 250, 300, 350];

export type XAxisConfig = {
  ticks: number[];
  domain: [number, number];
};

export type YAxisConfig = {
  domain: [number, number];
  ticks: number[];
};

/** Tick spacing chosen to keep 3–6 labels in the popup width at every zoom level. */
export const getTickIntervalMs = (timeSpanHours: number): number => {
  if (timeSpanHours <= 0.75) return 10 * MINUTE_MS;
  if (timeSpanHours <= 1.25) return 15 * MINUTE_MS;
  if (timeSpanHours <= 2) return HOUR_MS / 2;
  if (timeSpanHours <= 6) return HOUR_MS;
  if (timeSpanHours <= 12) return 2 * HOUR_MS;
  if (timeSpanHours <= 18) return 3 * HOUR_MS;
  return 4 * HOUR_MS;
};

/** X-axis domain and clock-aligned ticks for the visible time range. */
export const calculateXAxisConfig = (range: TimeRange): XAxisConfig => {
  const tickIntervalMs = getTickIntervalMs((range.end - range.start) / HOUR_MS);
  // Keep the leftmost label clear of the axis edge so it is not clipped
  const firstTick =
    Math.ceil((range.start + tickIntervalMs / 4) / tickIntervalMs) *
    tickIntervalMs;

  const ticks: number[] = [];
  for (let tick = firstTick; tick <= range.end; tick += tickIntervalMs) {
    ticks.push(tick);
  }

  return { ticks, domain: [range.start, range.end] };
};

/** Y-axis domain/ticks padded around all plotted values, snapped to the tick interval. */
export const calculateYAxisConfig = (values: number[]): YAxisConfig => {
  if (values.length === 0) {
    return { domain: DEFAULT_Y_DOMAIN, ticks: DEFAULT_Y_TICKS };
  }

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const effectiveRange = Math.max(maxValue - minValue, Y_AXIS_CONFIG.minRange);
  const { tickInterval } = Y_AXIS_CONFIG;

  const paddedMin = Math.max(
    0,
    Math.floor(minValue - effectiveRange * Y_AXIS_CONFIG.paddingBottom),
  );
  const paddedMax = Math.ceil(
    maxValue + effectiveRange * Y_AXIS_CONFIG.paddingTop,
  );
  const domainMin = Math.floor(paddedMin / tickInterval) * tickInterval;
  const domainMax = Math.ceil(paddedMax / tickInterval) * tickInterval;

  const ticks: number[] = [];
  for (let tick = domainMin; tick <= domainMax; tick += tickInterval) {
    ticks.push(tick);
  }

  return { domain: [domainMin, domainMax], ticks };
};
