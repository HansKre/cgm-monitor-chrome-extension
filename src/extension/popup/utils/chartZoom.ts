import { CHART_ZOOM } from "../../config/glucoseConfig";

/** Inclusive time range in epoch milliseconds. */
export type TimeRange = { start: number; end: number };

/**
 * Visible chart window. `start: null` follows the newest data, so live readings
 * keep scrolling in; `duration: Infinity` shows the whole history.
 */
export type ZoomState = { start: number | null; duration: number };

export const INITIAL_ZOOM: ZoomState = {
  start: null,
  duration: Number.POSITIVE_INFINITY,
};

/** All readings plus the projection span, at least `minVisibleMs` wide; null without readings. */
export const getDataDomain = (readingTimes: number[]): TimeRange | null => {
  if (readingTimes.length === 0) return null;
  const end = Math.max(...readingTimes) + CHART_ZOOM.projectionSpanMs;
  const start = Math.min(
    Math.min(...readingTimes),
    end - CHART_ZOOM.minVisibleMs,
  );
  return { start, end };
};

const maxDuration = (domain: TimeRange): number =>
  Math.max(CHART_ZOOM.minVisibleMs, domain.end - domain.start);

const clampDuration = (duration: number, domain: TimeRange): number =>
  Number.isNaN(duration)
    ? maxDuration(domain)
    : Math.min(
        Math.max(duration, CHART_ZOOM.minVisibleMs),
        maxDuration(domain),
      );

/** Clamps the state into `domain`; a window touching the newest data follows it again. */
const normalize = (
  start: number | null,
  duration: number,
  domain: TimeRange,
): ZoomState => {
  const clampedDuration = clampDuration(duration, domain);
  if (clampedDuration >= maxDuration(domain)) return INITIAL_ZOOM;
  const latestStart = domain.end - clampedDuration;
  if (start === null || start >= latestStart) {
    return { start: null, duration: clampedDuration };
  }
  return { start: Math.max(start, domain.start), duration: clampedDuration };
};

/** The concrete time range the chart shows for `state`. */
export const resolveWindow = (
  state: ZoomState,
  domain: TimeRange,
): TimeRange => {
  const duration = clampDuration(state.duration, domain);
  const { start } = normalize(state.start, state.duration, domain);
  const resolvedStart = start ?? domain.end - duration;
  return { start: resolvedStart, end: resolvedStart + duration };
};

/**
 * Zooms by `factor` (> 1 zooms in) keeping `anchor` (a timestamp) at the same
 * screen position. Without an anchor the window center is kept, or the newest
 * data while following it.
 */
export const zoomBy = (
  state: ZoomState,
  domain: TimeRange,
  factor: number,
  anchor?: number,
): ZoomState => {
  if (!Number.isFinite(factor) || factor <= 0) return state;
  const current = resolveWindow(state, domain);
  const currentDuration = current.end - current.start;
  const duration = clampDuration(currentDuration / factor, domain);
  const pivot =
    anchor ??
    (state.start === null ? current.end : current.start + currentDuration / 2);
  const ratio = (pivot - current.start) / currentDuration;
  return normalize(pivot - ratio * duration, duration, domain);
};

/** Shifts the window by `deltaMs` (positive = later). */
export const panBy = (
  state: ZoomState,
  domain: TimeRange,
  deltaMs: number,
): ZoomState => {
  const current = resolveWindow(state, domain);
  return normalize(
    current.start + deltaMs,
    current.end - current.start,
    domain,
  );
};

export const isFullyZoomedIn = (state: ZoomState, domain: TimeRange): boolean =>
  clampDuration(state.duration, domain) <= CHART_ZOOM.minVisibleMs;

export const isFullyZoomedOut = (
  state: ZoomState,
  domain: TimeRange,
): boolean => clampDuration(state.duration, domain) >= maxDuration(domain);
