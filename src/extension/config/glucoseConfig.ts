// Glucose monitoring configuration
// Centralizes all glucose ranges, colors, labels, and chart settings

// Color constants for glucose zones
export const GLUCOSE_COLORS = {
  VERY_LOW: "#8B0000", // Dark Red
  LOW: "#ff9800", // Orange
  NORMAL: "#4caf50", // Green
  ELEVATED: "#ff9800", // Orange
  HIGH: "#f44336", // Red
  VERY_HIGH: "#8B0000", // Dark Red
} as const;

export type GlucoseZone = keyof typeof GLUCOSE_COLORS;

// Icon/badge text color per zone (black on orange for contrast)
export const GLUCOSE_TEXT_COLORS: Record<GlucoseZone, string> = {
  VERY_LOW: "#FFFFFF",
  LOW: "#000000",
  NORMAL: "#FFFFFF",
  ELEVATED: "#000000",
  HIGH: "#FFFFFF",
  VERY_HIGH: "#FFFFFF",
};

// Colors used when the latest reading is stale
export const STALE_COLORS = {
  background: "#808080",
  text: "#FFFFFF",
} as const;

// Glucose range thresholds
export const GLUCOSE_RANGES = {
  VERY_LOW: { min: 0, max: 69 },
  LOW: { min: 70, max: 99 },
  NORMAL: { min: 100, max: 155 },
  ELEVATED: { min: 156, max: 189 },
  HIGH: { min: 190, max: 249 },
  VERY_HIGH: { min: 250, max: 500 },
} as const;

// Standard clinical time-in-range target (used for PNG export stats).
// Intentionally different from GLUCOSE_RANGES.NORMAL, which drives chart zones.
export const TIR_RANGE = { min: 70, max: 180 } as const;

// Bounds applied to projected values (mg/dL)
export const PROJECTION_BOUNDS = { min: 40, max: 400 } as const;

// Reference lines configuration for chart
export const REFERENCE_LINES = {
  VERY_LOW_THRESHOLD: {
    value: 70,
    color: GLUCOSE_COLORS.VERY_LOW,
    label: "Very Low",
  },
  HIGH_THRESHOLD: {
    value: 190,
    color: GLUCOSE_COLORS.HIGH,
    label: "High",
  },
  VERY_HIGH_THRESHOLD: {
    value: 250,
    color: GLUCOSE_COLORS.VERY_HIGH,
    label: "Very High",
  },
} as const;

// DelayedReferenceArea configuration for normal range
export const REFERENCE_AREAS = {
  NORMAL: {
    y1: GLUCOSE_RANGES.NORMAL.min,
    y2: GLUCOSE_RANGES.NORMAL.max,
    fill: GLUCOSE_COLORS.NORMAL,
    fillOpacity: 0.2,
    label: "Normal Range",
  },
} as const;

// Y-axis configuration
export const Y_AXIS_CONFIG = {
  // Padding percentages for dynamic y-axis scaling
  paddingTop: 0.15, // 15% padding above max value
  paddingBottom: 0.1, // 10% padding below min value
  // Minimum range to show (prevents too zoomed in charts)
  minRange: 100,
  // Tick interval for dynamic ticks
  tickInterval: 25,
} as const;

// Chart styling configuration (theme-aware colors will be handled by theme context)
export const CHART_STYLES = {
  grid: {
    strokeDasharray: "3 3",
    // stroke color will be set by theme context
  },
  axis: {
    // stroke color will be set by theme context
    fontSize: 12,
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  referenceLine: {
    strokeDasharray: "2 2",
    strokeWidth: 1,
    strokeOpacity: 0.5,
  },
  separatorLine: {
    strokeDasharray: "3 3",
    strokeWidth: 1,
    strokeOpacity: 0.6,
    // color will be set by theme context
  },
  slopeLine: {
    strokeDasharray: "6 4",
    strokeWidth: 2,
    handleRadius: 6,
    handleHitRadius: 14, // invisible, larger target for easier grabbing
    pickedPointRadius: 5,
    // color will be set by theme context (interactive accent)
  },
  riseAnalysis: {
    measuredStrokeDasharray: "6 4",
    referenceStrokeDasharray: "3 3",
    strokeWidth: 2,
    endpointRadius: 3.5,
  },
} as const;

// Chart zoom/scroll limits and step sizes
export const CHART_ZOOM = {
  minVisibleMs: 30 * 60 * 1000, // ~6 readings at the 5-minute graph interval
  projectionSpanMs: 60 * 60 * 1000, // domain extends past the last reading for the projection
  buttonFactor: 2, // zoom in/out buttons halve/double the window
  wheelSensitivity: 0.002, // zoom factor per wheel deltaY pixel (exponential)
} as const;

// Projection uncertainty band configuration
export const PROJECTION_UNCERTAINTY = {
  base: 5, // ±5 mg/dL at first projection step (T+5min)
  stepPerInterval: 3, // +3 mg/dL per additional 5-min interval → ±20 at T+30m, ±38 at T+60m
} as const;

// Animation configuration
export const ANIMATION_CONFIG = {
  actualLine: {
    begin: 200,
    duration: 650,
  },
  projectedLines: {
    begin: 800,
    duration: 250,
  },
  referenceArea: {
    delay: 2500,
    duration: 250,
  },
} as const;

// Status labels for different glucose ranges
export const GLUCOSE_STATUS_LABELS = {
  VERY_LOW: "VERY LOW",
  LOW: "LOW",
  NORMAL: "NORMAL",
  ELEVATED: "ELEVATED",
  HIGH: "HIGH",
  VERY_HIGH: "VERY HIGH",
} as const;

// Utility functions
export const getGlucoseZone = (value: number): GlucoseZone => {
  if (value < GLUCOSE_RANGES.LOW.min) return "VERY_LOW";
  if (value <= GLUCOSE_RANGES.LOW.max) return "LOW";
  if (value <= GLUCOSE_RANGES.NORMAL.max) return "NORMAL";
  if (value <= GLUCOSE_RANGES.ELEVATED.max) return "ELEVATED";
  if (value <= GLUCOSE_RANGES.HIGH.max) return "HIGH";
  return "VERY_HIGH";
};

export const getGlucoseColor = (value: number): string => {
  const zone = getGlucoseZone(value);
  return GLUCOSE_COLORS[zone];
};

export type GlucoseStatus = {
  status: string;
  color: string;
};

export const getGlucoseStatus = (value: number): GlucoseStatus => {
  const zone = getGlucoseZone(value);
  return {
    status: GLUCOSE_STATUS_LABELS[zone],
    color: GLUCOSE_COLORS[zone],
  };
};
