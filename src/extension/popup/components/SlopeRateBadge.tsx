import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import {
  formatRate,
  getLineDuration,
  getRatePerMinute,
} from "../utils/slopeLine";
import type { SlopeLine } from "../utils/slopeLine";
import { ChartInfoBar } from "./ChartInfoBar";
import { SlopeRateValue } from "./SlopeRateValue";
import { TrendArrowIcon } from "./icons/TrendArrowIcon";

/** Same scale as CGM trend arrows: ±2 mg/dL/min or more points straight up/down. */
const FULL_TILT_MG_DL_PER_MIN = 2;

const trendRotation = (perMinute: number | null): number =>
  perMinute === null
    ? 0
    : -Math.max(-90, Math.min(90, (perMinute / FULL_TILT_MG_DL_PER_MIN) * 90));

type Props = {
  line: SlopeLine;
  onRemove: () => void;
};

/** Rate of change read off the ruler line. */
export const SlopeRateBadge: React.FC<Props> = ({ line, onRemove }) => {
  const { themeColors } = useTheme();
  const minutes = Math.round(getLineDuration(line) / 60_000);

  return (
    <ChartInfoBar
      testId="slope-rate-badge"
      closeLabel="Remove slope line"
      onClose={onRemove}
    >
      <span style={{ color: themeColors.interactive.primary, display: "flex" }}>
        <TrendArrowIcon rotation={trendRotation(getRatePerMinute(line))} />
      </span>
      <SlopeRateValue rate={formatRate(line, 1)} caption="mg/dL/min" />
      <SlopeRateValue rate={formatRate(line, 10)} caption="mg/dL/10 min" />
      <span
        data-testid="slope-rate-duration"
        style={{ fontSize: "11px", color: themeColors.text.secondary }}
      >
        over {minutes} min
      </span>
    </ChartInfoBar>
  );
};
