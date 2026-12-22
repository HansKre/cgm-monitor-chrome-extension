import type { GlucoseData } from "../../types";
import { getMeasurementTimestampMs } from "./timestampUtils";
import { getMgDl } from "./glucoseValue";

/**
 * Maps LibreLinkUp trend arrow identifiers (1–5) to display arrow symbols.
 */
export const getTrendArrowSymbol = (trendArrow?: number): string => {
  switch (trendArrow) {
    case 1:
      return "↓";
    case 2:
      return "↘";
    case 3:
      return "→";
    case 4:
      return "↗";
    case 5:
      return "↑";
    default:
      return "→";
  }
};

/**
 * Official Abbott FreeStyle Libre rate-of-change descriptions for trend arrows (1–5).
 */
export const getTrendArrowLabel = (trendArrow?: number): string => {
  switch (trendArrow) {
    case 1:
      return "Falling quickly (> 2 mg/dL/min)";
    case 2:
      return "Falling (1–2 mg/dL/min)";
    case 3:
      return "Stable (< 1 mg/dL/min)";
    case 4:
      return "Rising (1–2 mg/dL/min)";
    case 5:
      return "Rising quickly (> 2 mg/dL/min)";
    default:
      return "Stable (< 1 mg/dL/min)";
  }
};

const getLatestPrecedingReading = (
  current: GlucoseData,
  history: GlucoseData[],
): GlucoseData | undefined => {
  const currentTime = getMeasurementTimestampMs(current);
  if (!Number.isFinite(currentTime)) {
    return undefined;
  }

  let latestPrev: GlucoseData | undefined;
  let latestPrevTime = -Infinity;

  for (const item of history) {
    const itemTime = getMeasurementTimestampMs(item);
    if (!Number.isFinite(itemTime)) {
      continue;
    }
    if (itemTime < currentTime && itemTime > latestPrevTime) {
      latestPrev = item;
      latestPrevTime = itemTime;
    }
  }

  return latestPrev;
};

/**
 * Calculates the glucose delta between the current reading and the immediately preceding historical reading.
 */
export const calculateDelta = (
  current?: GlucoseData,
  history: GlucoseData[] = [],
): number | null => {
  if (!current) {
    return null;
  }
  const previous = getLatestPrecedingReading(current, history);
  if (!previous) {
    return null;
  }
  return getMgDl(current) - getMgDl(previous);
};

/**
 * Formats a signed numeric delta (e.g. "+5", "-3", "0", or "--" if unavailable).
 */
export const formatDelta = (delta: number | null): string => {
  if (delta === null || !Number.isFinite(delta)) {
    return "--";
  }
  const rounded = Math.round(delta);
  if (rounded > 0) {
    return `+${rounded}`;
  }
  return `${rounded}`;
};

/**
 * Calculates trend arrow identifier (1–5) from rate of change in mg/dL per minute
 * matching Abbott's official medical thresholds.
 */
export const calculateTrendArrowFromHistory = (
  current?: GlucoseData,
  history: GlucoseData[] = [],
): number | undefined => {
  if (!current) {
    return undefined;
  }
  const previous = getLatestPrecedingReading(current, history);
  if (!previous) {
    return undefined;
  }

  const currentTime = getMeasurementTimestampMs(current);
  const previousTime = getMeasurementTimestampMs(previous);
  const timeDeltaMinutes = (currentTime - previousTime) / (60 * 1000);

  if (timeDeltaMinutes < 1 || timeDeltaMinutes > 35) {
    return undefined;
  }

  const deltaMgPerDl = getMgDl(current) - getMgDl(previous);
  const ratePerMinute = deltaMgPerDl / timeDeltaMinutes;

  if (ratePerMinute > 2.0) {
    return 5;
  }
  if (ratePerMinute >= 1.0) {
    return 4;
  }
  if (ratePerMinute <= -2.0) {
    return 1;
  }
  if (ratePerMinute <= -1.0) {
    return 2;
  }
  return 3;
};

/**
 * Returns the explicit trend arrow if available, otherwise computes it from historical readings.
 */
export const resolveTrendArrow = (
  current?: GlucoseData,
  history: GlucoseData[] = [],
): number | undefined => {
  if (!current) {
    return undefined;
  }
  if (current.TrendArrow !== undefined && current.TrendArrow !== null) {
    return current.TrendArrow;
  }
  return calculateTrendArrowFromHistory(current, history);
};

/**
 * Picks the chronologically newest reading from an array of glucose readings using UTC-first timestamps.
 */
export const getLatestReading = (
  data: GlucoseData[] = [],
): GlucoseData | undefined => {
  if (data.length === 0) {
    return undefined;
  }

  let latest = data[0];
  let latestTime = getMeasurementTimestampMs(latest);

  for (let i = 1; i < data.length; i++) {
    const candidate = data[i];
    const candidateTime = getMeasurementTimestampMs(candidate);
    if (
      Number.isFinite(candidateTime) &&
      (!Number.isFinite(latestTime) || candidateTime > latestTime)
    ) {
      latest = candidate;
      latestTime = candidateTime;
    }
  }

  return latest;
};
