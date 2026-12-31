import { useState } from "react";
import type { TimeRange } from "../utils/chartZoom";
import { fitLine, nearestReading, placeLine } from "../utils/slopeLine";
import type { ChartPoint, SlopeLine } from "../utils/slopeLine";

/**
 * Ruler line state with two exclusive modes: a freely placed line, or picking
 * two readings (`pickedPoints` not null) that a least-squares line is fit between.
 */
export const useSlopeLine = (
  readings: ChartPoint[],
  visibleWindow: TimeRange,
) => {
  const [line, setLine] = useState<SlopeLine | null>(null);
  const [pickedPoints, setPickedPoints] = useState<ChartPoint[] | null>(null);

  const toggleRuler = () => {
    setPickedPoints(null);
    setLine(line ? null : placeLine(visibleWindow, readings));
  };

  const togglePicker = () => {
    if (pickedPoints) {
      setPickedPoints(null);
      return;
    }
    setLine(null);
    setPickedPoints([]);
  };

  /** Snaps the tap to the nearest reading; the second pick fits the line. */
  const pick = (time: number) => {
    const reading = nearestReading(time, readings);
    if (!pickedPoints || !reading) return;
    if (pickedPoints.some((p) => p.time === reading.time)) return;
    const [first] = pickedPoints;
    if (!first) {
      setPickedPoints([reading]);
      return;
    }
    const fitted = fitLine(first.time, reading.time, readings);
    setLine(fitted);
    setPickedPoints(fitted ? null : []);
  };

  return {
    line,
    setLine,
    pickedPoints,
    toggleRuler,
    togglePicker,
    pick,
    clearLine: () => setLine(null),
    cancelPicking: () => setPickedPoints(null),
  };
};
