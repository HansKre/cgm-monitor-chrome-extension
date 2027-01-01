import React from "react";
import type { ChartPoint, SlopeLine } from "../utils/slopeLine";
import type { TrendAnalysis } from "../utils/trendDetection";
import { ChartLegend } from "./ChartLegend";
import { PointPickerHint } from "./PointPickerHint";
import { SlopeRateBadge } from "./SlopeRateBadge";
import { TrendAnalysisList } from "./TrendAnalysisList";
import { TrendThresholdLegend } from "./TrendThresholdLegend";

type Props = {
  currentValue?: number;
  line: SlopeLine | null;
  pickedPoints: ChartPoint[] | null;
  trends?: TrendAnalysis[];
  onRemoveLine: () => void;
  onCancelPicking: () => void;
};

/** Below the chart: picking hint, slope rate, or optional trend summary + legend. */
export const ChartFooter: React.FC<Props> = ({
  currentValue,
  line,
  pickedPoints,
  trends = [],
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
      <TrendAnalysisList trends={trends} />
      <TrendThresholdLegend />
      <ChartLegend currentValue={currentValue} />
    </div>
  );
};
