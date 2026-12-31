import React, { useRef, useState } from "react";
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
import { useChartZoom } from "../hooks/useChartZoom";
import { useSlopeLine } from "../hooks/useSlopeLine";
import { useTrendSettings } from "../hooks/useTrendSettings";
import { exportChartAsPng } from "../utils/chartPngExporter";
import { formatChartData, toChartReadings } from "../utils/glucoseUtils";
import type { ChartDataPoint } from "../utils/glucoseUtils";
import { calculateXAxisConfig, calculateYAxisConfig } from "../utils/chartAxis";
import { getDataDomain } from "../utils/chartZoom";
import type { TimeRange } from "../utils/chartZoom";
import { findVisibleTrends } from "../utils/trendDetection";
import type { ChartPoint } from "../utils/slopeLine";
import { formatTime24h } from "../../utils/formatTime";
import { ChartInteractionLayer } from "./ChartInteractionLayer";
import { ChartFooter } from "./ChartFooter";
import { ChartLoadingStates } from "./ChartLoadingStates";
import { ChartTitle } from "./ChartTitle";
import { ChartToolbar } from "./ChartToolbar";
import { ExportChartButton } from "./ExportChartButton";
import { GlucoseLines } from "./GlucoseLines";
import { GlucoseTooltip } from "./GlucoseTooltip";
import { PickedPointsLayer } from "./PickedPointsLayer";
import { ReferenceElements } from "./ReferenceElements";
import { SlopeLineControls } from "./SlopeLineControls";
import { SlopeLineLayer } from "./SlopeLineLayer";
import { TrendAnalysisLayer } from "./TrendAnalysisLayer";
import { ZoomControls } from "./ZoomControls";

type ExportProps = {
  currentValue?: number;
  lastUpdate?: number;
  isStale?: boolean;
  trendArrow?: number;
  delta?: number | null;
};

type Props = ExportProps & {
  data: GlucoseData[];
  error?: string | null;
  loading: boolean;
};

type ContentProps = ExportProps & {
  data: GlucoseData[];
  chartData: ChartDataPoint[];
  readings: ChartPoint[];
  dataDomain: TimeRange;
};

export const GlucoseChart: React.FC<Props> = ({
  data,
  error,
  loading,
  ...exportProps
}) => {
  const chartData = data?.length ? formatChartData(data) : [];
  const readings = toChartReadings(chartData);
  const dataDomain = getDataDomain(readings.map((r) => r.time));

  if (error || loading || !dataDomain) {
    return (
      <ChartLoadingStates
        error={error}
        loading={loading}
        hasData={readings.length > 0}
      />
    );
  }

  return (
    <GlucoseChartContent
      data={data}
      chartData={chartData}
      readings={readings}
      dataDomain={dataDomain}
      {...exportProps}
    />
  );
};

const GlucoseChartContent: React.FC<ContentProps> = ({
  data,
  chartData,
  readings,
  dataDomain,
  currentValue,
  lastUpdate,
  isStale = false,
  trendArrow,
  delta = null,
}) => {
  const { resolvedTheme, themeColors } = useTheme();
  const themeChartStyles = getThemeAwareChartStyles(resolvedTheme);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const zoom = useChartZoom(dataDomain);
  const { visibleWindow } = zoom;
  const slope = useSlopeLine(readings, visibleWindow);
  const { config: trendConfig } = useTrendSettings();
  const visibleTrends =
    slope.line === null && slope.pickedPoints === null
      ? findVisibleTrends(readings, visibleWindow, trendConfig)
      : [];
  const [isDraggingSlope, setIsDraggingSlope] = useState(false);
  const suppressTooltip = isDraggingSlope && slope.line !== null;

  const xAxisConfig = calculateXAxisConfig(visibleWindow);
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
      <ChartToolbar
        left={
          <ZoomControls
            visibleDurationMs={visibleWindow.end - visibleWindow.start}
            canZoomIn={zoom.canZoomIn}
            canZoomOut={zoom.canZoomOut}
            isFollowingLatest={zoom.isFollowingLatest}
            onZoomIn={zoom.zoomIn}
            onZoomOut={zoom.zoomOut}
            onShowLatest={zoom.showLatest}
          />
        }
        right={
          <SlopeLineControls
            isRulerActive={slope.line !== null}
            isPicking={slope.pickedPoints !== null}
            onToggleRuler={slope.toggleRuler}
            onTogglePicker={slope.togglePicker}
          />
        }
      />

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
        <ResponsiveContainer width="100%" height={256}>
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
              domain={xAxisConfig.domain}
              allowDataOverflow
              scale="time"
              ticks={xAxisConfig.ticks}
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
            <Tooltip content={<GlucoseTooltip hidden={suppressTooltip} />} />

            <GlucoseLines data={data} currentValue={currentValue} />
            <ReferenceElements data={data} />
            {visibleTrends.length > 0 && (
              <TrendAnalysisLayer trends={visibleTrends} />
            )}
            <ChartInteractionLayer
              onZoom={zoom.zoomAt}
              onScroll={zoom.scroll}
              onTap={slope.pickedPoints ? slope.pick : undefined}
            />
            {slope.pickedPoints && (
              <PickedPointsLayer points={slope.pickedPoints} />
            )}
            {slope.line && (
              <SlopeLineLayer
                line={slope.line}
                onChange={slope.setLine}
                onDraggingChange={setIsDraggingSlope}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ChartFooter
        currentValue={currentValue}
        line={slope.line}
        pickedPoints={slope.pickedPoints}
        trends={visibleTrends}
        onRemoveLine={slope.clearLine}
        onCancelPicking={slope.cancelPicking}
      />
    </div>
  );
};
