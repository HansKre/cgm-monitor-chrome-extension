import { DefaultZIndexes } from "recharts";

/** Recharts z-index layers for custom overlays: above all built-in chart layers. */
export const CHART_LAYERS = {
  riseAnalysis: DefaultZIndexes.label + 50,
  interaction: DefaultZIndexes.label + 100,
  slopeLine: DefaultZIndexes.label + 200,
} as const;
