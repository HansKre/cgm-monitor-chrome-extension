import { Y_AXIS_CONFIG } from "../../config/glucoseConfig";

const HOUR_MS = 60 * 60 * 1000;
const PROJECTION_SPAN_MS = HOUR_MS;
const DEFAULT_Y_DOMAIN: [number, number] = [0, 350];
const DEFAULT_Y_TICKS = [0, 50, 100, 150, 200, 250, 300, 350];

export type XAxisConfig = {
  ticks?: number[];
  interval: 0 | "preserveStartEnd";
  domain?: [number, number];
};

export type YAxisConfig = {
  domain: [number, number];
  ticks: number[];
};

/** Tick spacing chosen to keep 4–6 labels in the popup width. */
export const getTickIntervalMs = (timeSpanHours: number): number => {
  if (timeSpanHours <= 2) return HOUR_MS / 2;
  if (timeSpanHours <= 6) return HOUR_MS;
  if (timeSpanHours <= 12) return 2 * HOUR_MS;
  if (timeSpanHours <= 18) return 3 * HOUR_MS;
  return 4 * HOUR_MS;
};

/**
 * X-axis ticks/domain for the given actual (non-projected) timestamps.
 * The domain extends 60 minutes past the last reading to fit the projection.
 */
export const calculateXAxisConfig = (actualTimes: number[]): XAxisConfig => {
  if (actualTimes.length === 0) {
    return { interval: "preserveStartEnd" };
  }

  const minTime = Math.min(...actualTimes);
  const maxTime = Math.max(...actualTimes);
  const tickIntervalMs = getTickIntervalMs((maxTime - minTime) / HOUR_MS);
  const roundedMinTime = Math.floor(minTime / tickIntervalMs) * tickIntervalMs;
  const roundedMaxTime = Math.ceil(maxTime / tickIntervalMs) * tickIntervalMs;

  const ticks: number[] = [];
  for (
    let tick = roundedMinTime;
    tick <= roundedMaxTime;
    tick += tickIntervalMs
  ) {
    ticks.push(tick);
  }

  return {
    // Drop the first tick to avoid a clipped leftmost label
    ticks: ticks.slice(1),
    interval: 0,
    domain: [minTime, Math.max(roundedMaxTime, maxTime + PROJECTION_SPAN_MS)],
  };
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
