import React from "react";
import {
  calculateDelta,
  getLatestReading,
  resolveTrendArrow,
} from "../../utils/trendUtils";
import type { StoredGlucoseData } from "../hooks/useGlucoseData";
import { GlucoseChart } from "./GlucoseChart";
import { GlucoseStatus } from "./GlucoseStatus";

type Props = {
  glucoseData: StoredGlucoseData;
  loading: boolean;
  isAutoHealing: boolean;
  error: string | null;
  onRefresh: () => void;
};

export const GraphTab: React.FC<Props> = ({
  glucoseData,
  loading,
  isAutoHealing,
  error,
  onRefresh,
}) => {
  const history = glucoseData.data || [];
  const latestReading = getLatestReading(history);
  const trendArrow = resolveTrendArrow(latestReading, history);
  const delta = calculateDelta(latestReading, history);

  return (
    <div data-testid="graph-tab" className="tab-pane active">
      <GlucoseStatus
        value={glucoseData.value}
        lastUpdate={glucoseData.lastUpdate}
        loading={loading}
        onRefresh={onRefresh}
        isStale={glucoseData.isStale}
        lastError={glucoseData.lastError}
        isAutoHealing={isAutoHealing}
        trendArrow={trendArrow}
        delta={delta}
      />
      <GlucoseChart
        data={history}
        currentValue={glucoseData.value}
        lastUpdate={glucoseData.lastUpdate}
        isStale={glucoseData.isStale}
        trendArrow={trendArrow}
        delta={delta}
        error={error}
        loading={loading}
      />
    </div>
  );
};
