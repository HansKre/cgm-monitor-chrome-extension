import React from "react";
import type { ChartPoint, SlopeLine } from "../utils/slopeLine";
import { ChartLegend } from "./ChartLegend";
import { PointPickerHint } from "./PointPickerHint";
import { SlopeRateBadge } from "./SlopeRateBadge";

type Props = {
  currentValue?: number;
  line: SlopeLine | null;
  pickedPoints: ChartPoint[] | null;
  onRemoveLine: () => void;
  onCancelPicking: () => void;
};

/** Below the chart: picking hint, slope rate, or the legend. */
export const ChartFooter: React.FC<Props> = ({
  currentValue,
  line,
  pickedPoints,
  onRemoveLine,
  onCancelPicking,
}) => {
  if (pickedPoints) {
    return (
      <PointPickerHint
        pickedCount={pickedPoints.length}
        onCancel={onCancelPicking}
      />
    );
  }
  if (line) return <SlopeRateBadge line={line} onRemove={onRemoveLine} />;
  return <ChartLegend currentValue={currentValue} />;
};
