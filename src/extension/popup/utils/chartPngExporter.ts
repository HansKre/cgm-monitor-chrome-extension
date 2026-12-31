import type { GlucoseData } from "../../../types";
import {
  CHART_STYLES,
  GLUCOSE_COLORS,
  STALE_COLORS,
  TIR_RANGE,
  getGlucoseColor,
  getGlucoseStatus,
} from "../../config/glucoseConfig";
import { getMgDl } from "../../utils/glucoseValue";
import { formatTime24hWithSeconds } from "../../utils/formatTime";
import { formatDelta, getTrendArrowSymbol } from "../../utils/trendUtils";
import {
  buildExportFilename,
  calculateChartSummaryStats,
  formatExportDateRange,
  formatExportTimestamp,
  remapDarkColorToLight,
} from "./chartExportUtils";

export type ChartExportPayload = {
  svgElement: SVGSVGElement;
  data: GlucoseData[];
  currentValue?: number;
  lastUpdate?: number;
  isStale?: boolean;
  trendArrow?: number;
  delta?: number | null;
  sourceTheme: "light" | "dark";
};

type PreparedChartSvg = {
  svgMarkup: string;
  width: number;
  height: number;
};

const CARD_WIDTH = 440;
const PADDING_X = 24;
const CONTENT_WIDTH = CARD_WIDTH - PADDING_X * 2;
const EXPORT_SCALE = 3;
const FONT_FAMILY = CHART_STYLES.axis.fontFamily;
const MONOSPACE_FONT =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

const hexToRgba = (hexColor: string, alpha: number): string => {
  const cleaned = hexColor.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    return `rgba(76, 175, 80, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void => {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const parsePositiveNumber = (value: string | null): number | null => {
  if (!value) {
    return null;
  }
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const remapElementColorsForLightTheme = (element: Element): void => {
  const tagName = element.tagName.toLowerCase();
  const isTextElement = tagName === "text" || tagName === "tspan";
  const role = isTextElement ? "text" : "stroke";
  const attrName = isTextElement ? "fill" : "stroke";

  const attrValue = element.getAttribute(attrName);
  if (attrValue) {
    const mapped = remapDarkColorToLight(attrValue, role);
    if (mapped !== attrValue) {
      element.setAttribute(attrName, mapped);
    }
  }

  if (element instanceof SVGElement || element instanceof HTMLElement) {
    const inlineValue = isTextElement
      ? element.style.fill
      : element.style.stroke;
    if (inlineValue) {
      const mapped = remapDarkColorToLight(inlineValue, role);
      if (mapped !== inlineValue) {
        if (isTextElement) {
          element.style.fill = mapped;
        } else {
          element.style.stroke = mapped;
        }
      }
    }
  }
};

export const prepareChartSvgForLightExport = (
  svgElement: SVGSVGElement,
  sourceTheme: "light" | "dark",
): PreparedChartSvg => {
  const clonedNode = svgElement.cloneNode(true);
  if (!(clonedNode instanceof SVGSVGElement)) {
    throw new Error("Failed to clone chart SVG element");
  }

  const rect = svgElement.getBoundingClientRect();
  const width =
    (rect.width > 0 ? rect.width : null) ??
    parsePositiveNumber(svgElement.getAttribute("width")) ??
    368;
  const height =
    (rect.height > 0 ? rect.height : null) ??
    parsePositiveNumber(svgElement.getAttribute("height")) ??
    256;

  clonedNode.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clonedNode.setAttribute("width", String(width));
  clonedNode.setAttribute("height", String(height));
  if (!clonedNode.getAttribute("viewBox")) {
    clonedNode.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }
  clonedNode.style.fontFamily = FONT_FAMILY;

  // Strip transient hover overlays and interactive controls (slope line handles)
  const hoverElements = clonedNode.querySelectorAll(
    ".recharts-active-dot, .recharts-tooltip-cursor, .chart-interactive",
  );
  hoverElements.forEach((el) => el.remove());

  if (sourceTheme === "dark") {
    const elements = clonedNode.querySelectorAll("*");
    elements.forEach(remapElementColorsForLightTheme);
  }

  const serializer = new XMLSerializer();
  const svgMarkup = serializer.serializeToString(clonedNode);

  return { svgMarkup, width, height };
};

const loadSvgAsImage = (svgMarkup: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to rasterize chart SVG for PNG export"));
    };

    image.src = url;
  });

const getTimeInRangeColor = (percent: number): string => {
  if (percent >= 70) {
    return "#2e7d2e";
  }
  if (percent >= 50) {
    return "#b45309";
  }
  return "#c62828";
};

const formatLastUpdated = (lastUpdate: number, isStale: boolean): string => {
  const timeText = formatTime24hWithSeconds(new Date(lastUpdate));
  return `Last updated: ${timeText}${isStale ? " (Stale)" : ""}`;
};

const drawStatusPill = (
  ctx: CanvasRenderingContext2D,
  label: string,
  color: string,
  rightX: number,
  centerY: number,
): void => {
  ctx.save();
  ctx.font = `600 10px ${FONT_FAMILY}`;
  const textWidth = ctx.measureText(label).width;
  const pillWidth = textWidth + 16;
  const pillHeight = 20;
  const x = rightX - pillWidth;
  const y = centerY - pillHeight / 2;

  drawRoundedRect(ctx, x, y, pillWidth, pillHeight, 10);
  ctx.fillStyle = hexToRgba(color, 0.12);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(color, 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + pillWidth / 2, centerY + 0.5);
  ctx.restore();
};

const drawLegendRow = (
  ctx: CanvasRenderingContext2D,
  centerY: number,
  seriesColor: string,
): void => {
  const items = [
    { label: "Actual", kind: "solid" as const },
    { label: "Projection", kind: "dashed" as const },
    { label: "Uncertainty", kind: "band" as const },
    {
      label: `Target ${TIR_RANGE.min}–${TIR_RANGE.max}`,
      kind: "target" as const,
    },
  ];

  ctx.save();
  ctx.font = `500 10.5px ${FONT_FAMILY}`;
  const swatchWidth = 14;
  const swatchGap = 5;
  const itemGap = 14;

  const itemWidths = items.map(
    (item) => swatchWidth + swatchGap + ctx.measureText(item.label).width,
  );
  const totalWidth =
    itemWidths.reduce((acc, w) => acc + w, 0) + itemGap * (items.length - 1);

  let cursorX = (CARD_WIDTH - totalWidth) / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  items.forEach((item, index) => {
    if (item.kind === "solid") {
      ctx.strokeStyle = seriesColor;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(cursorX, centerY);
      ctx.lineTo(cursorX + swatchWidth, centerY);
      ctx.stroke();
    } else if (item.kind === "dashed") {
      ctx.save();
      ctx.strokeStyle = seriesColor;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(cursorX, centerY);
      ctx.lineTo(cursorX + swatchWidth, centerY);
      ctx.stroke();
      ctx.restore();
    } else if (item.kind === "band") {
      drawRoundedRect(ctx, cursorX, centerY - 4, swatchWidth, 8, 2);
      ctx.fillStyle = hexToRgba(seriesColor, 0.25);
      ctx.fill();
    } else {
      drawRoundedRect(ctx, cursorX, centerY - 4, swatchWidth, 8, 2);
      ctx.fillStyle = hexToRgba(GLUCOSE_COLORS.NORMAL, 0.18);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(GLUCOSE_COLORS.NORMAL, 0.45);
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }

    ctx.fillStyle = "#666666";
    ctx.fillText(item.label, cursorX + swatchWidth + swatchGap, centerY + 0.5);
    cursorX += itemWidths[index] + itemGap;
  });

  ctx.restore();
};

export const renderDoctorReportCanvas = async (
  payload: ChartExportPayload,
): Promise<HTMLCanvasElement> => {
  const {
    svgElement,
    data,
    currentValue,
    lastUpdate,
    isStale = false,
    trendArrow,
    delta = null,
    sourceTheme,
  } = payload;

  const { svgMarkup, width, height } = prepareChartSvgForLightExport(
    svgElement,
    sourceTheme,
  );
  const chartImage = await loadSvgAsImage(svgMarkup);
  const stats = calculateChartSummaryStats(data);

  const chartDrawWidth = CONTENT_WIDTH;
  const chartDrawHeight = Math.round(CONTENT_WIDTH * (height / width));

  const headerTop = 24;
  const headerHeight = 40;
  const readingRowY = headerTop + headerHeight + 16;
  const readingRowHeight = 44;
  const statsSectionY = readingRowY + readingRowHeight + 16;
  const statsCardHeight = 54;
  const chartHeaderY = stats
    ? statsSectionY + statsCardHeight + 20
    : readingRowY + readingRowHeight + 20;
  const chartY = chartHeaderY + 22;
  const legendY = chartY + chartDrawHeight + 18;
  const footerDividerY = legendY + 20;
  const footerTextY = footerDividerY + 18;
  const cardHeight = footerTextY + 22;

  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH * EXPORT_SCALE;
  canvas.height = cardHeight * EXPORT_SCALE;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context for PNG export");
  }

  ctx.scale(EXPORT_SCALE, EXPORT_SCALE);

  // Crisp print-friendly white background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);

  // Subtle top accent line using current glucose status color
  const lastPoint = data[data.length - 1];
  const lastPointMgDl = lastPoint ? getMgDl(lastPoint) : undefined;
  const displayValue = currentValue ?? lastPointMgDl;
  const seriesColor = getGlucoseColor(lastPointMgDl ?? displayValue ?? 100);
  const statusInfo =
    displayValue !== undefined ? getGlucoseStatus(displayValue) : null;
  const readingColor = isStale
    ? STALE_COLORS.background
    : (statusInfo?.color ?? "#666666");

  ctx.fillStyle = isStale
    ? "#9e9e9e"
    : (statusInfo?.color ?? GLUCOSE_COLORS.NORMAL);
  ctx.fillRect(0, 0, CARD_WIDTH, 4);

  // 1. Header row
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `600 17px ${FONT_FAMILY}`;
  ctx.fillStyle = "#1f2937";
  ctx.fillText("CGM Glucose Report", PADDING_X, headerTop);

  if (stats) {
    ctx.font = `400 11.5px ${FONT_FAMILY}`;
    ctx.fillStyle = "#666666";
    ctx.fillText(
      formatExportDateRange(stats.startTimestampMs, stats.endTimestampMs),
      PADDING_X,
      headerTop + 23,
    );
  }

  if (statusInfo) {
    drawStatusPill(
      ctx,
      isStale ? `${statusInfo.status} · STALE` : statusInfo.status,
      isStale ? "#6b7280" : statusInfo.color,
      CARD_WIDTH - PADDING_X,
      headerTop + 14,
    );
  }

  // 2. Current reading row
  const readingBaselineY = readingRowY + 34;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 36px ${MONOSPACE_FONT}`;
  ctx.fillStyle = readingColor;
  const valueText = displayValue !== undefined ? String(displayValue) : "--";
  ctx.fillText(valueText, PADDING_X, readingBaselineY);

  let nextX = PADDING_X + ctx.measureText(valueText).width;
  if (displayValue !== undefined) {
    const arrowText = getTrendArrowSymbol(trendArrow);
    ctx.font = `700 26px ${FONT_FAMILY}`;
    ctx.fillText(arrowText, nextX + 4, readingBaselineY - 2);
    nextX += 4 + ctx.measureText(arrowText).width + 8;

    if (delta !== null && delta !== undefined) {
      ctx.font = `700 12.5px ${MONOSPACE_FONT}`;
      ctx.fillStyle = readingColor;
      ctx.fillText(formatDelta(delta), nextX, readingBaselineY - 14);
    }

    ctx.font = `400 12px ${FONT_FAMILY}`;
    ctx.fillStyle = hexToRgba(readingColor, 0.85);
    ctx.fillText("mg/dL", nextX, readingBaselineY - 1);
  }

  if (lastUpdate !== undefined) {
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.font = `400 11px ${FONT_FAMILY}`;
    ctx.fillStyle = isStale ? "#888888" : "#666666";
    ctx.fillText(
      formatLastUpdated(lastUpdate, isStale),
      CARD_WIDTH - PADDING_X,
      readingBaselineY - 2,
    );
  }

  // 3. Summary stats row
  if (stats) {
    const gap = 8;
    const statCardWidth = (CONTENT_WIDTH - gap * 2) / 3;
    const cards = [
      {
        label: "AVERAGE",
        value: `${stats.average} mg/dL`,
        color: "#1f2937",
      },
      {
        label: "MIN – MAX",
        value: `${stats.min} – ${stats.max}`,
        sublabel: "mg/dL",
        color: "#1f2937",
      },
      {
        label: `IN RANGE (${TIR_RANGE.min}–${TIR_RANGE.max})`,
        value: `${stats.timeInRangePercent}%`,
        color: getTimeInRangeColor(stats.timeInRangePercent),
      },
    ];

    cards.forEach((card, index) => {
      const cardX = PADDING_X + index * (statCardWidth + gap);
      drawRoundedRect(
        ctx,
        cardX,
        statsSectionY,
        statCardWidth,
        statsCardHeight,
        8,
      );
      ctx.fillStyle = "#f8f9fa";
      ctx.fill();
      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = `600 9.5px ${FONT_FAMILY}`;
      ctx.fillStyle = "#666666";
      ctx.fillText(card.label, cardX + statCardWidth / 2, statsSectionY + 10);

      ctx.textBaseline = "alphabetic";
      ctx.font = `700 14.5px ${FONT_FAMILY}`;
      ctx.fillStyle = card.color;
      if (card.sublabel) {
        const valueWidth = ctx.measureText(card.value).width;
        ctx.font = `400 10px ${FONT_FAMILY}`;
        const subWidth = ctx.measureText(` ${card.sublabel}`).width;
        const startX = cardX + (statCardWidth - (valueWidth + subWidth)) / 2;

        ctx.textAlign = "left";
        ctx.font = `700 14.5px ${FONT_FAMILY}`;
        ctx.fillStyle = card.color;
        ctx.fillText(card.value, startX, statsSectionY + 41);

        ctx.font = `400 10px ${FONT_FAMILY}`;
        ctx.fillStyle = "#666666";
        ctx.fillText(
          ` ${card.sublabel}`,
          startX + valueWidth,
          statsSectionY + 41,
        );
      } else {
        ctx.fillText(card.value, cardX + statCardWidth / 2, statsSectionY + 41);
      }
    });
  }

  // 4. Chart section header
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillStyle = "#333333";
  ctx.fillText("Glucose Trends", PADDING_X, chartHeaderY);

  if (stats) {
    ctx.textAlign = "right";
    ctx.font = `400 11px ${FONT_FAMILY}`;
    ctx.fillStyle = "#666666";
    ctx.fillText(
      `${stats.count} ${stats.count === 1 ? "reading" : "readings"}`,
      CARD_WIDTH - PADDING_X,
      chartHeaderY + 2,
    );
  }

  // Chart SVG image
  ctx.drawImage(chartImage, PADDING_X, chartY, chartDrawWidth, chartDrawHeight);

  // 5. Legend row
  drawLegendRow(ctx, legendY, seriesColor);

  // 6. Footer
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PADDING_X, footerDividerY);
  ctx.lineTo(CARD_WIDTH - PADDING_X, footerDividerY);
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `500 10px ${FONT_FAMILY}`;
  ctx.fillStyle = "#888888";
  ctx.fillText("CGM Glucose Monitor", PADDING_X, footerTextY);

  ctx.textAlign = "right";
  ctx.font = `400 10px ${FONT_FAMILY}`;
  ctx.fillStyle = "#888888";
  ctx.fillText(
    `Exported ${formatExportTimestamp(Date.now())}`,
    CARD_WIDTH - PADDING_X,
    footerTextY,
  );

  return canvas;
};

export const exportChartAsPng = async (
  payload: ChartExportPayload,
): Promise<string> => {
  const canvas = await renderDoctorReportCanvas(payload);
  const dataUrl = canvas.toDataURL("image/png");
  const stats = calculateChartSummaryStats(payload.data);
  const filename = buildExportFilename(
    stats?.endTimestampMs ?? payload.lastUpdate ?? Date.now(),
  );

  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return filename;
};
