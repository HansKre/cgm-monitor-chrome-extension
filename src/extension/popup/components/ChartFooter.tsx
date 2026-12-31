import React from "react";
import type { ChartPoint, SlopeLine } from "../utils/slopeLine";
import type { RiseAnalysis } from "../utils/riseDetection";
import { ChartLegend } from "./ChartLegend";
import { PointPickerHint } from "./PointPickerHint";
import { RiseAnalysisBadge } from "./RiseAnalysisBadge";
import { SlopeRateBadge } from "./SlopeRateBadge";

type Props = {
  currentValue?: number;
  line: SlopeLine | null;
  pickedPoints: ChartPoint[] | null;
  riseAnalysis?: RiseAnalysis | null;
  onRemoveLine: () => void;
  onCancelPicking: () => void;
};

/** Below the chart: picking hint, slope rate, or optional rise summary + legend. */
export const ChartFooter: React.FC<Props> = ({
  currentValue,
  line,
  pickedPoints,
  riseAnalysis = null,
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
  return (
    <div data-testid="chart-footer">
      {riseAnalysis && <RiseAnalysisBadge analysis={riseAnalysis} />}
      <ChartLegend currentValue={currentValue} />
    </div>
  );
};
