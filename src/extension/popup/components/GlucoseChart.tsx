import React, { useRef } from "react";
import {
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { GlucoseData } from "../../../types";
import { getThemeAwareChartStyles } from "../config/themeConfig";
import { useTheme } from "../contexts/ThemeContext";
import { exportChartAsPng } from "../utils/chartPngExporter";
import { formatChartData } from "../utils/glucoseUtils";
import { calculateXAxisConfig, calculateYAxisConfig } from "../utils/chartAxis";
import { getDataDomain, INITIAL_ZOOM, resolveWindow } from "../utils/chartZoom";
import { formatTime24h } from "../../utils/formatTime";
import { ChartLegend } from "./ChartLegend";
import { ChartLoadingStates } from "./ChartLoadingStates";
import { ChartTitle } from "./ChartTitle";
import { ExportChartButton } from "./ExportChartButton";
import { GlucoseLines } from "./GlucoseLines";
import { GlucoseTooltip } from "./GlucoseTooltip";
import { ReferenceElements } from "./ReferenceElements";

type Props = {
  data: GlucoseData[];
  currentValue?: number;
  lastUpdate?: number;
  isStale?: boolean;
  trendArrow?: number;
  delta?: number | null;
  error?: string | null;
  loading: boolean;
};

export const GlucoseChart: React.FC<Props> = ({
  data,
  currentValue,
  lastUpdate,
  isStale = false,
  trendArrow,
  delta = null,
  error,
  loading,
}) => {
  const { resolvedTheme, themeColors } = useTheme();
  const themeChartStyles = getThemeAwareChartStyles(resolvedTheme);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  if (error || loading || !data || data.length === 0) {
    return (
      <ChartLoadingStates
        error={error}
        loading={loading}
        hasData={data && data.length > 0}
      />
    );
  }

  const chartData = formatChartData(data);

  const dataDomain = getDataDomain(
    chartData.filter((d) => !d.isProjected).map((d) => d.time),
  );
  const xAxisConfig = dataDomain
    ? calculateXAxisConfig(resolveWindow(INITIAL_ZOOM, dataDomain))
    : undefined;
  const yAxisConfig = calculateYAxisConfig(
    chartData
      .flatMap((d) => [
        d.value,
        d.timeAwareProjectedValue,
        d.projectionLowerBound,
        d.projectionUpperBound,
      ])
      .filter((v): v is number => v !== null),
  );

  const handleExportPng = async () => {
    const svgCandidate = chartContainerRef.current?.querySelector(
      "svg.recharts-surface",
    );
    if (!(svgCandidate instanceof SVGSVGElement)) {
      throw new Error("Chart SVG not available for export");
    }

    await exportChartAsPng({
      svgElement: svgCandidate,
      data,
      currentValue,
      lastUpdate,
      isStale,
      trendArrow,
      delta,
      sourceTheme: resolvedTheme,
    });
  };

  return (
    <div
      data-testid="glucose-chart"
      style={{
        background: themeColors.background.primary,
        padding: "0 16px 16px",
      }}
    >
      <ChartTitle action={<ExportChartButton onExport={handleExportPng} />} />

      <div
        ref={chartContainerRef}
        data-testid="chart-container"
        style={{
          background: themeColors.background.primary,
          borderRadius: "0",
          padding: "0",
          margin: "0px -16px",
        }}
      >
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart
            data={chartData}
            margin={{ top: 5, right: 20, left: 4, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray={themeChartStyles.grid.strokeDasharray}
              stroke={themeChartStyles.grid.stroke}
            />
            <XAxis
              type="number"
              dataKey="time"
              domain={xAxisConfig?.domain ?? ["dataMin", "dataMax"]}
              scale="time"
              ticks={xAxisConfig?.ticks}
              interval={0}
              tickFormatter={(timestamp) => formatTime24h(new Date(timestamp))}
              tick={{
                fontSize: themeChartStyles.axis.fontSize,
                fontFamily: themeChartStyles.axis.fontFamily,
                fill: themeColors.text.secondary,
              }}
              axisLine={{ stroke: themeChartStyles.axis.stroke }}
            />
            <YAxis
              domain={yAxisConfig.domain}
              ticks={yAxisConfig.ticks}
              tick={{
                fontSize: themeChartStyles.axis.fontSize,
                fontFamily: themeChartStyles.axis.fontFamily,
                fill: themeColors.text.secondary,
              }}
              axisLine={{ stroke: themeChartStyles.axis.stroke }}
              width={50}
              label={{
                value: "mg/dL",
                angle: -90,
                position: "insideLeft",
                style: {
                  textAnchor: "middle",
                  fill: themeColors.text.secondary,
                  fontSize: 11,
                },
                offset: 6,
              }}
            />
            <Tooltip content={<GlucoseTooltip />} />

            <GlucoseLines data={data} currentValue={currentValue} />
            <ReferenceElements data={data} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ChartLegend currentValue={currentValue} />
    </div>
  );
};
