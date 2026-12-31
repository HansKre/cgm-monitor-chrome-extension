import React from "react";
import { getGlucoseColor } from "../../config/glucoseConfig";
import { getThemeAwareChartStyles } from "../config/themeConfig";
import { useTheme } from "../contexts/ThemeContext";
import type { ChartDataPoint } from "../utils/glucoseUtils";

type TooltipEntry = {
  dataKey?: string | number | ((obj: unknown) => unknown);
  value?: unknown;
  payload?: unknown;
};

type Props = {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
  hidden?: boolean;
};

type RowProps = {
  label: string;
  value: number | null;
  color: string;
};

const isChartDataPoint = (v: unknown): v is ChartDataPoint =>
  typeof v === "object" && v !== null && "isProjected" in v && "timeLabel" in v;

const TooltipRow: React.FC<RowProps> = ({ label, value, color }) =>
  value === null ? null : (
    <p data-testid="glucose-tooltip-row" style={{ color, margin: "2px 0" }}>
      {label}: {value} mg/dL
    </p>
  );

export const GlucoseTooltip: React.FC<Props> = ({
  active,
  payload,
  hidden = false,
}) => {
  const { resolvedTheme, themeColors } = useTheme();
  const themeChartStyles = getThemeAwareChartStyles(resolvedTheme);

  if (hidden || !active || !payload?.length) return null;

  const rawPoint = payload[0]?.payload;
  const point = isChartDataPoint(rawPoint) ? rawPoint : undefined;

  const containerStyle: React.CSSProperties = {
    backgroundColor: themeColors.background.primary,
    border: `1px solid ${themeColors.border.primary}`,
    borderRadius: "4px",
    padding: "8px 12px",
    fontFamily: themeChartStyles.axis.fontFamily,
    fontSize: "12px",
  };
  const labelStyle: React.CSSProperties = {
    color: themeColors.text.primary,
    margin: "0 0 4px",
    fontWeight: "bold",
  };

  if (point?.isProjected) {
    const low = point.projectionLowerBound;
    const mid = point.timeAwareProjectedValue;
    const high =
      point.projectionUpperBound !== null
        ? Math.round(point.projectionUpperBound)
        : null;
    const color = getGlucoseColor(mid ?? low ?? 100);

    return (
      <div data-testid="glucose-tooltip" style={containerStyle}>
        <p style={labelStyle}>Time: {point.timeLabel}</p>
        <TooltipRow label="Projected High" value={high} color={color} />
        <TooltipRow label="Projected Mid" value={mid} color={color} />
        <TooltipRow label="Projected Low" value={low} color={color} />
      </div>
    );
  }

  const rawValue = payload.find((p) => p.dataKey === "value")?.value;
  if (typeof rawValue !== "number") return null;

  return (
    <div data-testid="glucose-tooltip" style={containerStyle}>
      <p style={labelStyle}>Time: {point?.timeLabel}</p>
      <TooltipRow
        label="Glucose"
        value={rawValue}
        color={getGlucoseColor(rawValue)}
      />
    </div>
  );
};
