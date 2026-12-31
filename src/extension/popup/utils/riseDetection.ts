import type { TimeRange } from "./chartZoom";
import { linearRegression } from "./linearRegression";
import type {
  CalloutBounds,
  CalloutPlacement,
  CalloutSize,
  ChartPoint,
  ScreenPoint,
  SlopeLine,
} from "./slopeLine";

const MINUTE_MS = 60 * 1000;
const GAP_THRESHOLD_MS = 30 * MINUTE_MS;
const REVERSAL_HYSTERESIS_MG_DL = 10;
const MIN_RISE_DURATION_MIN = 15;
const MIN_RISE_DELTA_MG_DL = 15;
const MIN_RISE_RATE_PER_MIN = 0.4; // 4 mg/dL per 10 min
const ELBOW_MIN_SINGLE_RMSE = 5;
const ELBOW_MAX_SSE_RATIO = 0.65;
const ELBOW_LEFT_MIN_MIN = 10;
const ELBOW_RIGHT_PLATEAU_MIN_MIN = 15;
const ELBOW_RIGHT_PLATEAU_MAX_SLOPE = 0.3;
const LOCAL_SNAP_WINDOW_MIN = 10;
const MIN_R_SQUARED = 0.55;

export const RISE_BASELINE_BOUNDS = { min: 4, max: 25 } as const;
export const RISE_DEVIATION_BOUNDS = { min: 5, max: 100 } as const;

export type RiseDetectionConfig = {
  baselineRatePer10Min: number;
  deviationThresholdPercent: number;
};

export const DEFAULT_RISE_CONFIG: RiseDetectionConfig = {
  baselineRatePer10Min: 10,
  deviationThresholdPercent: 20,
};

export type RiseAnalysis = {
  trough: ChartPoint;
  peak: ChartPoint;
  measuredLine: SlopeLine;
  referenceLine: SlopeLine | null;
  isOvershoot: boolean;
  isOngoing: boolean;
  deviationPercent: number;
  estimatedEndMgDl: number | null;
  config: RiseDetectionConfig;
};

type RawSwing = { startIdx: number; endIdx: number; isOngoing: boolean };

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

export const clampRiseConfig = (
  config: Partial<RiseDetectionConfig>,
): RiseDetectionConfig => ({
  baselineRatePer10Min: clamp(
    config.baselineRatePer10Min ?? DEFAULT_RISE_CONFIG.baselineRatePer10Min,
    RISE_BASELINE_BOUNDS,
    DEFAULT_RISE_CONFIG.baselineRatePer10Min,
  ),
  deviationThresholdPercent: clamp(
    config.deviationThresholdPercent ??
      DEFAULT_RISE_CONFIG.deviationThresholdPercent,
    RISE_DEVIATION_BOUNDS,
    DEFAULT_RISE_CONFIG.deviationThresholdPercent,
  ),
});

export const getOvershootTriggerRate = (config: RiseDetectionConfig): number =>
  config.baselineRatePer10Min * (1 + config.deviationThresholdPercent / 100);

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

const extractRisingSwings = (run: ChartPoint[]): RawSwing[] => {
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
        troughIdx = i;
      }
    } else if (mode === "rising") {
      if (y >= run[peakIdx].mgDl) {
        peakIdx = i;
      } else if (run[peakIdx].mgDl - y >= REVERSAL_HYSTERESIS_MG_DL) {
        swings.push({ startIdx: troughIdx, endIdx: peakIdx, isOngoing: false });
        mode = "falling";
        troughIdx = i;
      }
    } else {
      if (y <= run[troughIdx].mgDl) {
        troughIdx = i;
      } else if (y - run[troughIdx].mgDl >= REVERSAL_HYSTERESIS_MG_DL) {
        mode = "rising";
        peakIdx = i;
      }
    }
  }

  if (mode === "rising" && peakIdx > troughIdx) {
    swings.push({ startIdx: troughIdx, endIdx: peakIdx, isOngoing: true });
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

/** Exact closed-form 3×3 OLS for `y = alpha + leftSlope * min(x, 0) + rightSlope * max(x, 0)`. */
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
      minutesBetween(run[cand].time, run[end].time) >= MIN_RISE_DURATION_MIN &&
      run[end].mgDl - run[cand].mgDl >= MIN_RISE_DELTA_MG_DL &&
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
      minutesBetween(run[start].time, run[cand].time) >=
        MIN_RISE_DURATION_MIN &&
      run[cand].mgDl - run[start].mgDl >= MIN_RISE_DELTA_MG_DL &&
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
      minutesBetween(run[k].time, run[end].time) < MIN_RISE_DURATION_MIN ||
      run[end].mgDl - run[k].mgDl < MIN_RISE_DELTA_MG_DL
    ) {
      continue;
    }
    const fit = hingedFit(run, start, end, k);
    if (
      !fit ||
      fit.leftSlope >= MIN_RISE_RATE_PER_MIN ||
      fit.rightSlope < MIN_RISE_RATE_PER_MIN ||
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
      minutesBetween(run[start].time, run[k].time) < MIN_RISE_DURATION_MIN ||
      minutesBetween(run[k].time, run[end].time) <
        ELBOW_RIGHT_PLATEAU_MIN_MIN ||
      run[k].mgDl - run[start].mgDl < MIN_RISE_DELTA_MG_DL
    ) {
      continue;
    }
    const fit = hingedFit(run, start, end, k);
    if (
      !fit ||
      fit.leftSlope < MIN_RISE_RATE_PER_MIN ||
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
  const originalEnd = swing.endIdx;
  const startIdx =
    findLeftTrimmedStart(swing.startIdx, swing.endIdx, run) ?? swing.startIdx;
  const trimmedEnd = findRightTrimmedEnd(startIdx, swing.endIdx, run);
  const endIdx = trimmedEnd ?? swing.endIdx;
  const isOngoing = endIdx < originalEnd ? false : swing.isOngoing;
  return { startIdx, endIdx, isOngoing };
};

const evaluateSwing = (
  swing: RawSwing,
  run: ChartPoint[],
  config: RiseDetectionConfig,
): RiseAnalysis | null => {
  const start = run[swing.startIdx];
  const end = run[swing.endIdx];
  const durationMinutes = minutesBetween(start.time, end.time);
  if (
    durationMinutes < MIN_RISE_DURATION_MIN ||
    end.mgDl - start.mgDl < MIN_RISE_DELTA_MG_DL
  ) {
    return null;
  }
  const fit = olsFit(run, swing.startIdx, swing.endIdx);
  if (
    !fit ||
    fit.slopePerMin < MIN_RISE_RATE_PER_MIN ||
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
  const measuredRatePer10Min = fit.slopePerMin * 10;
  const isOvershoot = measuredRatePer10Min > getOvershootTriggerRate(config);
  const deviationPercent =
    ((measuredRatePer10Min - config.baselineRatePer10Min) /
      config.baselineRatePer10Min) *
    100;

  let estimatedEndMgDl: number | null = null;
  let referenceLine: SlopeLine | null = null;
  if (isOvershoot) {
    estimatedEndMgDl =
      start.mgDl + (config.baselineRatePer10Min / 10) * durationMinutes;
    referenceLine = {
      start,
      end: { time: end.time, mgDl: estimatedEndMgDl },
    };
  }

  return {
    trough: start,
    peak: end,
    measuredLine,
    referenceLine,
    isOvershoot,
    isOngoing: swing.isOngoing,
    deviationPercent,
    estimatedEndMgDl,
    config,
  };
};

/** Detects all sustained, noise-resilient glucose rises across sensor-gap runs. */
export const detectGlucoseRises = (
  readings: ChartPoint[],
  config: RiseDetectionConfig = DEFAULT_RISE_CONFIG,
): RiseAnalysis[] => {
  const safeConfig = clampRiseConfig(config);
  const runs = splitIntoRuns(readings);
  const analyses: RiseAnalysis[] = [];

  for (const run of runs) {
    if (run.length < 2) continue;
    const swings = extractRisingSwings(run);
    for (const rawSwing of swings) {
      const refined = refineSwingBounds(rawSwing, run);
      const analysis = evaluateSwing(refined, run, safeConfig);
      if (analysis) analyses.push(analysis);
    }
  }
  return analyses;
};

/** Returns the most recent detected rise intersecting `visibleWindow`. */
export const findLatestVisibleRise = (
  readings: ChartPoint[],
  visibleWindow: TimeRange,
  config: RiseDetectionConfig = DEFAULT_RISE_CONFIG,
): RiseAnalysis | null => {
  const candidates = detectGlucoseRises(readings, config).filter(
    (r) =>
      r.peak.time >= visibleWindow.start && r.trough.time <= visibleWindow.end,
  );
  return candidates.reduce<RiseAnalysis | null>(
    (latest, r) =>
      latest === null || r.peak.time > latest.peak.time ? r : latest,
    null,
  );
};

const REF_BADGE_GAP = 12;
const REF_BADGE_PADDING = 4;

/** Places the expected-baseline endpoint pill below the line, flipping above near the bottom edge. */
export const computeReferenceBadgePosition = (
  endpoint: ScreenPoint,
  size: CalloutSize,
  bounds: CalloutBounds,
): CalloutPlacement => {
  const belowY = endpoint.y + REF_BADGE_GAP;
  const maxY = bounds.y + bounds.height - size.height - REF_BADGE_PADDING;
  const side: "above" | "below" = belowY <= maxY ? "below" : "above";
  const y =
    side === "below"
      ? belowY
      : Math.max(
          bounds.y + REF_BADGE_PADDING,
          endpoint.y - REF_BADGE_GAP - size.height,
        );

  const minX = bounds.x + REF_BADGE_PADDING;
  const maxX = Math.max(
    minX,
    bounds.x + bounds.width - size.width - REF_BADGE_PADDING,
  );
  const x = Math.min(maxX, Math.max(minX, endpoint.x - size.width / 2));
  return { x, y, side };
};
