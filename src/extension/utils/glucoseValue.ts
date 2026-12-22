import type { GlucoseData } from "../../types";

const MG_DL_PER_MMOL_L = 18.0182;
const MMOL_L_UNITS = 0;

/**
 * Returns the reading in mg/dL regardless of the account's display unit.
 * `Value` is in the user's unit (mmol/L when `GlucoseUnits` is 0), so prefer `ValueInMgPerDl`.
 */
export const getMgDl = (reading: GlucoseData): number => {
  if (Number.isFinite(reading.ValueInMgPerDl)) {
    return reading.ValueInMgPerDl;
  }
  return reading.GlucoseUnits === MMOL_L_UNITS
    ? Math.round(reading.Value * MG_DL_PER_MMOL_L)
    : reading.Value;
};
