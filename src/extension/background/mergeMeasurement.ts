import type { GlucoseData } from "../../types";
import { getMgDl } from "../utils/glucoseValue";
import { getMeasurementTimestampMs } from "../utils/timestampUtils";

const byTimestamp = (left: GlucoseData, right: GlucoseData): number =>
  getMeasurementTimestampMs(left) - getMeasurementTimestampMs(right);

/**
 * Merges the current measurement into the (sorted) graph history:
 * - appended when it is at least 1 minute newer than the last graph point,
 * - replaces the last point when it is within ±1 minute and differs,
 * - ignored when the graph data is newer.
 */
export const mergeMeasurement = (
  graphData: GlucoseData[],
  currentMeasurement?: GlucoseData,
): GlucoseData[] => {
  const processed =
    graphData.length > 0
      ? [...graphData]
      : currentMeasurement
        ? [currentMeasurement]
        : [];
  processed.sort(byTimestamp);

  if (!currentMeasurement || processed.length === 0) {
    return processed;
  }

  const lastIndex = processed.length - 1;
  const lastDataPoint = processed[lastIndex];
  const lastDataTimeMs = getMeasurementTimestampMs(lastDataPoint);
  const measurementTimeMs = getMeasurementTimestampMs(currentMeasurement);

  if (!Number.isFinite(lastDataTimeMs) || !Number.isFinite(measurementTimeMs)) {
    return processed;
  }

  const diffMinutes = (measurementTimeMs - lastDataTimeMs) / (1000 * 60);
  const merged: GlucoseData = { ...lastDataPoint, ...currentMeasurement };

  if (diffMinutes >= 1) {
    processed.push(merged);
  } else if (
    diffMinutes >= -1 &&
    getMgDl(lastDataPoint) !== getMgDl(currentMeasurement)
  ) {
    processed[lastIndex] = merged;
  }

  return processed;
};
