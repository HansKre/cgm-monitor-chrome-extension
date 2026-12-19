import type { GlucoseData } from "../../../types";
import { getMeasurementTimestampMs } from "../../utils/timestampUtils";
import { DARK_THEME, LIGHT_THEME } from "../config/themeConfig";

export const TARGET_RANGE_MIN = 70;
export const TARGET_RANGE_MAX = 180;

export type ChartSummaryStats = {
  count: number;
  average: number;
  min: number;
  max: number;
  timeInRangePercent: number;
  startTimestampMs: number;
  endTimestampMs: number;
};

export type SvgColorRole = "text" | "stroke";

export const calculateChartSummaryStats = (
  data: GlucoseData[],
): ChartSummaryStats | null => {
  const validPoints = data
    .map((item) => ({
      value: item.Value,
      timestampMs: getMeasurementTimestampMs(item),
    }))
    .filter(
      (point) =>
        Number.isFinite(point.value) && Number.isFinite(point.timestampMs),
    );

  if (validPoints.length === 0) {
    return null;
  }

  let sum = 0;
  let min = validPoints[0].value;
  let max = validPoints[0].value;
  let inRangeCount = 0;
  let startTimestampMs = validPoints[0].timestampMs;
  let endTimestampMs = validPoints[0].timestampMs;

  for (const point of validPoints) {
    sum += point.value;
    if (point.value < min) {
      min = point.value;
    }
    if (point.value > max) {
      max = point.value;
    }
    if (point.value >= TARGET_RANGE_MIN && point.value <= TARGET_RANGE_MAX) {
      inRangeCount += 1;
    }
    if (point.timestampMs < startTimestampMs) {
      startTimestampMs = point.timestampMs;
    }
    if (point.timestampMs > endTimestampMs) {
      endTimestampMs = point.timestampMs;
    }
  }

  const count = validPoints.length;

  return {
    count,
    average: Math.round(sum / count),
    min,
    max,
    timeInRangePercent: Math.round((inRangeCount / count) * 100),
    startTimestampMs,
    endTimestampMs,
  };
};

const formatDateShort = (date: Date, includeYear: boolean): string =>
  date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(includeYear ? { year: "numeric" } : {}),
  });

const formatTime24h = (date: Date): string =>
  date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export const formatExportDateRange = (
  startMs: number,
  endMs: number,
): string => {
  const start = new Date(startMs);
  const end = new Date(endMs);

  if (startMs === endMs) {
    return `${formatDateShort(start, true)} · ${formatTime24h(start)}`;
  }

  const isSameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (isSameDay) {
    return `${formatDateShort(start, true)} · ${formatTime24h(start)} – ${formatTime24h(end)}`;
  }

  return `${formatDateShort(start, false)}, ${formatTime24h(start)} – ${formatDateShort(end, true)}, ${formatTime24h(end)}`;
};

export const formatExportTimestamp = (timestampMs: number): string => {
  const date = new Date(timestampMs);
  return `${formatDateShort(date, true)}, ${formatTime24h(date)}`;
};

const pad2 = (value: number): string => String(value).padStart(2, "0");

export const buildExportFilename = (timestampMs: number): string => {
  const date = new Date(timestampMs);
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const hour = pad2(date.getHours());
  const minute = pad2(date.getMinutes());
  return `cgm-glucose-${year}-${month}-${day}_${hour}-${minute}.png`;
};

const toHexByte = (channel: number): string => {
  const clamped = Math.max(0, Math.min(255, Math.round(channel)));
  return clamped.toString(16).padStart(2, "0");
};

const normalizeColorToHex = (color: string): string | null => {
  const trimmed = color.trim().toLowerCase();

  const shortHexMatch = trimmed.match(/^#([0-9a-f]{3})$/);
  if (shortHexMatch) {
    const [r, g, b] = shortHexMatch[1];
    return `#${r}${r}${g}${g}${b}${b}`;
  }

  const fullHexMatch = trimmed.match(/^#([0-9a-f]{6})$/);
  if (fullHexMatch) {
    return `#${fullHexMatch[1]}`;
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(?:1|1\.0+))?\s*\)$/,
  );
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (r <= 255 && g <= 255 && b <= 255) {
      return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    }
  }

  return null;
};

const DARK_TO_LIGHT_TEXT_MAP: Record<string, string> = {
  [DARK_THEME.text.secondary.toLowerCase()]: LIGHT_THEME.text.secondary,
  [DARK_THEME.text.primary.toLowerCase()]: LIGHT_THEME.text.primary,
};

const DARK_TO_LIGHT_STROKE_MAP: Record<string, string> = {
  [DARK_THEME.chart.grid.toLowerCase()]: LIGHT_THEME.chart.grid,
  [DARK_THEME.chart.axis.toLowerCase()]: LIGHT_THEME.chart.axis,
  [DARK_THEME.chart.separator.toLowerCase()]: LIGHT_THEME.chart.separator,
};

export const remapDarkColorToLight = (
  color: string,
  role: SvgColorRole,
): string => {
  const normalized = normalizeColorToHex(color);
  if (!normalized) {
    return color;
  }

  const colorMap =
    role === "text" ? DARK_TO_LIGHT_TEXT_MAP : DARK_TO_LIGHT_STROKE_MAP;
  return colorMap[normalized] ?? color;
};
