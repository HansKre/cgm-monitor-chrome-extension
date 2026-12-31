import type { TimeRange } from "./chartZoom";
import { linearRegression } from "./linearRegression";
import type {
  CalloutBounds,
  CalloutSize,
  ChartPoint,
  ScreenPoint,
  SlopeLine,
} from "./slopeLine";

const MINUTE_MS = 60 * 1000;
const GAP_THRESHOLD_MS = 30 * MINUTE_MS;
const REVERSAL_HYSTERESIS_MG_DL = 10;
const MIN_DURATION_MIN = 15;
const MIN_DELTA_MG_DL = 15;
const MIN_ABS_RATE_PER_MIN = 0.4; // 4 mg/dL per 10 min
const ELBOW_MIN_SINGLE_RMSE = 5;
const ELBOW_MAX_SSE_RATIO = 0.65;
const ELBOW_LEFT_MIN_MIN = 10;
const ELBOW_RIGHT_PLATEAU_MIN_MIN = 15;
const ELBOW_RIGHT_PLATEAU_MAX_SLOPE = 0.3;
const LOCAL_SNAP_WINDOW_MIN = 10;
const MIN_R_SQUARED = 0.55;

export const TREND_BASELINE_BOUNDS = { min: 4, max: 25 } as const;
export const TREND_DEVIATION_BOUNDS = { min: 5, max: 100 } as const;

export type TrendDirection = "rising" | "falling";

export type TrendDetectionConfig = {
  riseBaselineRatePer10Min: number;
  fallBaselineRatePer10Min: number;
  deviationThresholdPercent: number;
};

export const DEFAULT_TREND_CONFIG: TrendDetectionConfig = {
  riseBaselineRatePer10Min: 10,
  fallBaselineRatePer10Min: 10,
  deviationThresholdPercent: 20,
};

export type TrendAnalysis = {
  id: string;
  direction: TrendDirection;
  start: ChartPoint;
  end: ChartPoint;
  measuredLine: SlopeLine;
  referenceLine: SlopeLine | null;
  isOvershoot: boolean;
  isOngoing: boolean;
  deviationPercent: number;
  estimatedEndMgDl: number | null;
  baselineRatePer10Min: number;
  config: TrendDetectionConfig;
};

type RawSwing = {
  direction: TrendDirection;
  startIdx: number;
  endIdx: number;
  isOngoing: boolean;
};

type OlsFit = {
  slopePerMin: number;
  intercept: number;
  sse: number;
  rmse: number;
  rSquared: number;
};

type HingedFit = {
  leftSlope: number;
  rightSlope: number;
  sse: number;
};

const clamp = (
  value: number,
  bounds: { min: number; max: number },
  fallback: number,
): number =>
  Number.isFinite(value)
    ? Math.min(bounds.max, Math.max(bounds.min, value))
    : fallback;

export const clampTrendConfig = (
  config: Partial<TrendDetectionConfig>,
): TrendDetectionConfig => ({
  riseBaselineRatePer10Min: clamp(
    config.riseBaselineRatePer10Min ??
      DEFAULT_TREND_CONFIG.riseBaselineRatePer10Min,
    TREND_BASELINE_BOUNDS,
    DEFAULT_TREND_CONFIG.riseBaselineRatePer10Min,
  ),
  fallBaselineRatePer10Min: clamp(
    config.fallBaselineRatePer10Min ??
      DEFAULT_TREND_CONFIG.fallBaselineRatePer10Min,
    TREND_BASELINE_BOUNDS,
    DEFAULT_TREND_CONFIG.fallBaselineRatePer10Min,
  ),
  deviationThresholdPercent: clamp(
    config.deviationThresholdPercent ??
      DEFAULT_TREND_CONFIG.deviationThresholdPercent,
    TREND_DEVIATION_BOUNDS,
    DEFAULT_TREND_CONFIG.deviationThresholdPercent,
  ),
});

export const getBaselineRate = (
  config: TrendDetectionConfig,
  direction: TrendDirection,
): number =>
  direction === "rising"
    ? config.riseBaselineRatePer10Min
    : config.fallBaselineRatePer10Min;

export const getOvershootTriggerRate = (
  config: TrendDetectionConfig,
  direction: TrendDirection,
): number =>
  getBaselineRate(config, direction) *
  (1 + config.deviationThresholdPercent / 100);

const minutesBetween = (earlier: number, later: number): number =>
  (later - earlier) / MINUTE_MS;

const splitIntoRuns = (readings: ChartPoint[]): ChartPoint[][] => {
  const sorted = [...readings].sort((a, b) => a.time - b.time);
  const deduped: ChartPoint[] = [];
  for (const point of sorted) {
    const last = deduped[deduped.length - 1];
    if (last && last.time === point.time) {
      deduped[deduped.length - 1] = point;
    } else {
      deduped.push(point);
    }
  }
  if (deduped.length === 0) return [];

  const runs: ChartPoint[][] = [];
  let current: ChartPoint[] = [deduped[0]];
  for (let i = 1; i < deduped.length; i += 1) {
    if (deduped[i].time - deduped[i - 1].time > GAP_THRESHOLD_MS) {
      runs.push(current);
      current = [deduped[i]];
    } else {
      current.push(deduped[i]);
    }
  }
  runs.push(current);
  return runs;
};

const extractSwings = (run: ChartPoint[]): RawSwing[] => {
  let mode: "undetermined" | "rising" | "falling" = "undetermined";
  let minIdx = 0;
  let maxIdx = 0;
  let troughIdx = 0;
  let peakIdx = 0;
  const swings: RawSwing[] = [];

  for (let i = 1; i < run.length; i += 1) {
    const y = run[i].mgDl;
    if (mode === "undetermined") {
      if (y <= run[minIdx].mgDl) minIdx = i;
      if (y >= run[maxIdx].mgDl) maxIdx = i;
      if (y - run[minIdx].mgDl >= REVERSAL_HYSTERESIS_MG_DL && minIdx < i) {
        mode = "rising";
        troughIdx = minIdx;
        peakIdx = i;
      } else if (
        run[maxIdx].mgDl - y >= REVERSAL_HYSTERESIS_MG_DL &&
        maxIdx < i
      ) {
        mode = "falling";
        peakIdx = maxIdx;
        troughIdx = i;
      }
    } else if (mode === "rising") {
      if (y >= run[peakIdx].mgDl) {
        peakIdx = i;
      } else if (run[peakIdx].mgDl - y >= REVERSAL_HYSTERESIS_MG_DL) {
        swings.push({
          direction: "rising",
          startIdx: troughIdx,
          endIdx: peakIdx,
          isOngoing: false,
        });
        mode = "falling";
        troughIdx = i;
      }
    } else {
      if (y <= run[troughIdx].mgDl) {
        troughIdx = i;
      } else if (y - run[troughIdx].mgDl >= REVERSAL_HYSTERESIS_MG_DL) {
        swings.push({
          direction: "falling",
          startIdx: peakIdx,
          endIdx: troughIdx,
          isOngoing: false,
        });
        mode = "rising";
        peakIdx = i;
      }
    }
  }

  if (mode === "rising" && peakIdx > troughIdx) {
    swings.push({
      direction: "rising",
      startIdx: troughIdx,
      endIdx: peakIdx,
      isOngoing: true,
    });
  } else if (mode === "falling" && troughIdx > peakIdx) {
    swings.push({
      direction: "falling",
      startIdx: peakIdx,
      endIdx: troughIdx,
      isOngoing: true,
    });
  }
  return swings;
};

const olsFit = (
  run: ChartPoint[],
  start: number,
  end: number,
): OlsFit | null => {
  const count = end - start + 1;
  if (count < 2) return null;
  const t0 = run[start].time;
  const samples = [];
  let sumY = 0;
  for (let i = start; i <= end; i += 1) {
    samples.push({ x: minutesBetween(t0, run[i].time), y: run[i].mgDl });
    sumY += run[i].mgDl;
  }
  const regression = linearRegression(samples);
  if (!regression) return null;
  const meanY = sumY / count;
  let sse = 0;
  let sst = 0;
  for (const s of samples) {
    const err = s.y - (regression.intercept + regression.slope * s.x);
    sse += err * err;
    const dy = s.y - meanY;
    sst += dy * dy;
  }
  const rmse = Math.sqrt(sse / count);
  const rSquared = sst > 1e-9 ? Math.max(0, 1 - sse / sst) : 0;
  return {
    slopePerMin: regression.slope,
    intercept: regression.intercept,
    sse,
    rmse,
    rSquared,
  };
};

const hingedFit = (
  run: ChartPoint[],
  start: number,
  end: number,
  knotIdx: number,
): HingedFit | null => {
  const tKnot = run[knotIdx].time;
  const n = end - start + 1;
  let su = 0;
  let sv = 0;
  let suu = 0;
  let svv = 0;
  let sy = 0;
  let suy = 0;
  let svy = 0;

  for (let i = start; i <= end; i += 1) {
    const x = minutesBetween(tKnot, run[i].time);
    const u = Math.min(x, 0);
    const v = Math.max(x, 0);
    const y = run[i].mgDl;
    su += u;
    sv += v;
    suu += u * u;
    svv += v * v;
    sy += y;
    suy += u * y;
    svy += v * y;
  }

  if (suu <= 1e-9 || svv <= 1e-9) return null;
  const denom = n - (su * su) / suu - (sv * sv) / svv;
  if (denom <= 1e-9) return null;
  const alpha = (sy - (su * suy) / suu - (sv * svy) / svv) / denom;
  const leftSlope = (suy - su * alpha) / suu;
  const rightSlope = (svy - sv * alpha) / svv;

  let sse = 0;
  for (let i = start; i <= end; i += 1) {
    const x = minutesBetween(tKnot, run[i].time);
    const predicted =
      alpha + leftSlope * Math.min(x, 0) + rightSlope * Math.max(x, 0);
    const err = run[i].mgDl - predicted;
    sse += err * err;
  }
  return { leftSlope, rightSlope, sse };
};

const snapToLocalTrough = (
  knot: number,
  start: number,
  end: number,
  run: ChartPoint[],
): number => {
  let best = knot;
  for (let cand = start; cand <= end - 2; cand += 1) {
    if (
      Math.abs(minutesBetween(run[knot].time, run[cand].time)) <=
        LOCAL_SNAP_WINDOW_MIN &&
      minutesBetween(run[cand].time, run[end].time) >= MIN_DURATION_MIN &&
      run[end].mgDl - run[cand].mgDl >= MIN_DELTA_MG_DL &&
      run[cand].mgDl <= run[best].mgDl
    ) {
      best = cand;
    }
  }
  return best;
};

const snapToLocalPeak = (
  knot: number,
  start: number,
  end: number,
  run: ChartPoint[],
): number => {
  let best = knot;
  for (let cand = start + 2; cand <= end; cand += 1) {
    if (
      Math.abs(minutesBetween(run[knot].time, run[cand].time)) <=
        LOCAL_SNAP_WINDOW_MIN &&
      minutesBetween(run[start].time, run[cand].time) >= MIN_DURATION_MIN &&
      run[cand].mgDl - run[start].mgDl >= MIN_DELTA_MG_DL &&
      run[cand].mgDl > run[best].mgDl
    ) {
      best = cand;
    }
  }
  return best;
};

const findLeftTrimmedStart = (
  start: number,
  end: number,
  run: ChartPoint[],
): number | null => {
  if (end - start < 4) return null;
  const single = olsFit(run, start, end);
  if (!single || single.rmse < ELBOW_MIN_SINGLE_RMSE) return null;

  let bestKnot: number | null = null;
  let bestSse = Infinity;
  for (let k = start + 1; k <= end - 2; k += 1) {
    if (
      minutesBetween(run[start].time, run[k].time) < ELBOW_LEFT_MIN_MIN ||
      minutesBetween(run[k].time, run[end].time) < MIN_DURATION_MIN ||
      run[end].mgDl - run[k].mgDl < MIN_DELTA_MG_DL
    ) {
      continue;
    }
    const fit = hingedFit(run, start, end, k);
    if (
      !fit ||
      fit.leftSlope >= MIN_ABS_RATE_PER_MIN ||
      fit.rightSlope < MIN_ABS_RATE_PER_MIN ||
      fit.rightSlope <= fit.leftSlope
    ) {
      continue;
    }
    if (fit.sse < bestSse) {
      bestSse = fit.sse;
      bestKnot = k;
    }
  }

  if (bestKnot === null || bestSse > single.sse * ELBOW_MAX_SSE_RATIO) {
    return null;
  }
  return snapToLocalTrough(bestKnot, start, end, run);
};

const findRightTrimmedEnd = (
  start: number,
  end: number,
  run: ChartPoint[],
): number | null => {
  if (end - start < 4) return null;
  const single = olsFit(run, start, end);
  if (!single || single.rmse < ELBOW_MIN_SINGLE_RMSE) return null;

  let bestKnot: number | null = null;
  let bestSse = Infinity;
  for (let k = start + 2; k <= end - 1; k += 1) {
    if (
      minutesBetween(run[start].time, run[k].time) < MIN_DURATION_MIN ||
      minutesBetween(run[k].time, run[end].time) <
        ELBOW_RIGHT_PLATEAU_MIN_MIN ||
      run[k].mgDl - run[start].mgDl < MIN_DELTA_MG_DL
    ) {
      continue;
    }
    const fit = hingedFit(run, start, end, k);
    if (
      !fit ||
      fit.leftSlope < MIN_ABS_RATE_PER_MIN ||
      fit.rightSlope >= ELBOW_RIGHT_PLATEAU_MAX_SLOPE
    ) {
      continue;
    }
    if (fit.sse < bestSse) {
      bestSse = fit.sse;
      bestKnot = k;
    }
  }

  if (bestKnot === null || bestSse > single.sse * ELBOW_MAX_SSE_RATIO) {
    return null;
  }
  return snapToLocalPeak(bestKnot, start, end, run);
};

const refineSwingBounds = (swing: RawSwing, run: ChartPoint[]): RawSwing => {
  const signedRun =
    swing.direction === "rising"
      ? run
      : run.map((p) => ({ time: p.time, mgDl: -p.mgDl }));
  const originalEnd = swing.endIdx;
  const startIdx =
    findLeftTrimmedStart(swing.startIdx, swing.endIdx, signedRun) ??
    swing.startIdx;
  const trimmedEnd = findRightTrimmedEnd(startIdx, swing.endIdx, signedRun);
  const endIdx = trimmedEnd ?? swing.endIdx;
  const isOngoing = endIdx < originalEnd ? false : swing.isOngoing;
  return { direction: swing.direction, startIdx, endIdx, isOngoing };
};

const evaluateSwing = (
  swing: RawSwing,
  run: ChartPoint[],
  config: TrendDetectionConfig,
): TrendAnalysis | null => {
  const sign = swing.direction === "rising" ? 1 : -1;
  const start = run[swing.startIdx];
  const end = run[swing.endIdx];
  const durationMinutes = minutesBetween(start.time, end.time);
  if (
    durationMinutes < MIN_DURATION_MIN ||
    sign * (end.mgDl - start.mgDl) < MIN_DELTA_MG_DL
  ) {
    return null;
  }
  const fit = olsFit(run, swing.startIdx, swing.endIdx);
  if (
    !fit ||
    sign * fit.slopePerMin < MIN_ABS_RATE_PER_MIN ||
    fit.rSquared < MIN_R_SQUARED
  ) {
    return null;
  }

  const measuredLine: SlopeLine = {
    start: { time: start.time, mgDl: fit.intercept },
    end: {
      time: end.time,
      mgDl: fit.intercept + fit.slopePerMin * durationMinutes,
    },
  };
  const measuredAbsRatePer10Min = Math.abs(fit.slopePerMin) * 10;
  const baseline = getBaselineRate(config, swing.direction);
  const isOvershoot =
    measuredAbsRatePer10Min > getOvershootTriggerRate(config, swing.direction);
  const deviationPercent =
    ((measuredAbsRatePer10Min - baseline) / baseline) * 100;

  let estimatedEndMgDl: number | null = null;
  let referenceLine: SlopeLine | null = null;
  if (isOvershoot) {
    estimatedEndMgDl = start.mgDl + sign * (baseline / 10) * durationMinutes;
    referenceLine = {
      start,
      end: { time: end.time, mgDl: estimatedEndMgDl },
    };
  }

  return {
    id: `${swing.direction}-${Math.round(start.time / 1000)}-${Math.round(end.time / 1000)}`,
    direction: swing.direction,
    start,
    end,
    measuredLine,
    referenceLine,
    isOvershoot,
    isOngoing: swing.isOngoing,
    deviationPercent,
    estimatedEndMgDl,
    baselineRatePer10Min: baseline,
    config,
  };
};

/** Detects all sustained, noise-resilient glucose rises and falls across sensor-gap runs. */
export const detectGlucoseTrends = (
  readings: ChartPoint[],
  config: TrendDetectionConfig = DEFAULT_TREND_CONFIG,
): TrendAnalysis[] => {
  const safeConfig = clampTrendConfig(config);
  const runs = splitIntoRuns(readings);
  const analyses: TrendAnalysis[] = [];

  for (const run of runs) {
    if (run.length < 2) continue;
    const swings = extractSwings(run);
    for (const rawSwing of swings) {
      const refined = refineSwingBounds(rawSwing, run);
      const analysis = evaluateSwing(refined, run, safeConfig);
      if (analysis) analyses.push(analysis);
    }
  }
  return analyses.sort((a, b) => a.end.time - b.end.time);
};

/** Returns all detected rises and falls intersecting `visibleWindow` in chronological order. */
export const findVisibleTrends = (
  readings: ChartPoint[],
  visibleWindow: TimeRange,
  config: TrendDetectionConfig = DEFAULT_TREND_CONFIG,
): TrendAnalysis[] =>
  detectGlucoseTrends(readings, config)
    .filter(
      (t) =>
        t.end.time >= visibleWindow.start && t.start.time <= visibleWindow.end,
    )
    .sort((a, b) => a.end.time - b.end.time);

export type ReferenceBadgeCandidate = {
  id: string;
  endpoint: ScreenPoint;
  direction: TrendDirection;
  size: CalloutSize;
};

export type PlacedReferenceBadge = {
  id: string;
  x: number;
  y: number;
  side: "above" | "below";
};

type Rect = { x: number; y: number; width: number; height: number };

const BADGE_GAP = 12;
const BADGE_PADDING = 4;
const BADGE_COLLISION_MARGIN = 4;

const rectsOverlap = (a: Rect, b: Rect): boolean =>
  a.x - BADGE_COLLISION_MARGIN < b.x + b.width &&
  a.x + a.width + BADGE_COLLISION_MARGIN > b.x &&
  a.y - BADGE_COLLISION_MARGIN < b.y + b.height &&
  a.y + a.height + BADGE_COLLISION_MARGIN > b.y;

/**
 * Places multiple expected-baseline pills newest-first with overlap avoidance.
 * Rising trends prefer below the endpoint (curve is above); falling trends prefer above.
 */
export const layoutReferenceBadges = (
  candidates: ReferenceBadgeCandidate[],
  bounds: CalloutBounds,
): PlacedReferenceBadge[] => {
  const placedRects: Rect[] = [];
  const placements: PlacedReferenceBadge[] = [];

  const makeRect = (
    candidate: ReferenceBadgeCandidate,
    side: "above" | "below",
  ): Rect | null => {
    const { width, height } = candidate.size;
    const minX = bounds.x + BADGE_PADDING;
    const maxX = Math.max(
      minX,
      bounds.x + bounds.width - width - BADGE_PADDING,
    );
    const x = Math.min(maxX, Math.max(minX, candidate.endpoint.x - width / 2));
    const y =
      side === "below"
        ? candidate.endpoint.y + BADGE_GAP
        : candidate.endpoint.y - BADGE_GAP - height;
    if (
      y < bounds.y + BADGE_PADDING ||
      y + height > bounds.y + bounds.height - BADGE_PADDING
    ) {
      return null;
    }
    return { x, y, width, height };
  };

  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const candidate = candidates[i];
    if (
      candidate.endpoint.x < bounds.x ||
      candidate.endpoint.x > bounds.x + bounds.width ||
      candidate.endpoint.y < bounds.y ||
      candidate.endpoint.y > bounds.y + bounds.height
    ) {
      continue;
    }

    const preferred: "above" | "below" =
      candidate.direction === "rising" ? "below" : "above";
    const alternate: "above" | "below" =
      preferred === "below" ? "above" : "below";

    for (const side of [preferred, alternate]) {
      const rect = makeRect(candidate, side);
      if (
        rect &&
        !placedRects.some((existing) => rectsOverlap(existing, rect))
      ) {
        placedRects.push(rect);
        placements.push({ id: candidate.id, x: rect.x, y: rect.y, side });
        break;
      }
    }
  }

  return placements.reverse();
};
