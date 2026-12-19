import type { GlucoseData } from "../../types";

type ParsedDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const buildValidatedTimestamp = (
  parts: ParsedDateParts,
  asUtc: boolean,
): number | null => {
  const { year, month, day, hour, minute, second } = parts;
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  if (
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  if (asUtc) {
    const ms = Date.UTC(year, month - 1, day, hour, minute, second);
    const check = new Date(ms);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return ms;
  }

  const localDate = new Date(year, month - 1, day, hour, minute, second);
  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day
  ) {
    return null;
  }
  return localDate.getTime();
};

const to24Hour = (hour: number, meridiem?: string): number | null => {
  if (!meridiem) {
    return hour >= 0 && hour <= 23 ? hour : null;
  }
  if (hour < 1 || hour > 12) {
    return null;
  }
  const upper = meridiem.toUpperCase();
  if (upper === "AM") {
    return hour === 12 ? 0 : hour;
  }
  if (upper === "PM") {
    return hour === 12 ? 12 : hour + 12;
  }
  return null;
};

/**
 * Parses LibreLinkUp timestamp strings across locales and whitespace variants.
 * Prefers explicit numeric regexes over locale-dependent `new Date(...)` parsing.
 */
export const parseLibreTimestamp = (
  value: string | undefined,
  asUtc: boolean = false,
): number | null => {
  if (!value) {
    return null;
  }

  const normalized = value
    .replace(/\u202F/g, " ")
    .replace(/\u00A0/g, " ")
    .trim();

  if (!normalized) {
    return null;
  }

  // Pattern 1: M/d/yyyy or d/M/yyyy with optional 12-hour AM/PM
  const slashMatch = normalized.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})(?:\s*(AM|PM))?$/i,
  );
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    const rawHour = Number(slashMatch[4]);
    const minute = Number(slashMatch[5]);
    const secondPart = Number(slashMatch[6]);
    const hour = to24Hour(rawHour, slashMatch[7]);
    if (hour !== null) {
      // LibreLinkUp primarily uses M/d/yyyy; fall back to d/M/yyyy when first > 12
      const candidates: Array<{ month: number; day: number }> =
        first > 12
          ? [{ month: second, day: first }]
          : second > 12
            ? [{ month: first, day: second }]
            : [
                { month: first, day: second },
                { month: second, day: first },
              ];
      for (const candidate of candidates) {
        const ms = buildValidatedTimestamp(
          {
            year,
            month: candidate.month,
            day: candidate.day,
            hour,
            minute,
            second: secondPart,
          },
          asUtc,
        );
        if (ms !== null) {
          return ms;
        }
      }
    }
  }

  // Pattern 2: d.M.yyyy HH:mm:ss
  const dotMatch = normalized.match(
    /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/,
  );
  if (dotMatch) {
    const ms = buildValidatedTimestamp(
      {
        day: Number(dotMatch[1]),
        month: Number(dotMatch[2]),
        year: Number(dotMatch[3]),
        hour: Number(dotMatch[4]),
        minute: Number(dotMatch[5]),
        second: Number(dotMatch[6]),
      },
      asUtc,
    );
    if (ms !== null) {
      return ms;
    }
  }

  // Pattern 3: yyyy-MM-dd HH:mm:ss
  const sqlMatch = normalized.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})$/,
  );
  if (sqlMatch) {
    const ms = buildValidatedTimestamp(
      {
        year: Number(sqlMatch[1]),
        month: Number(sqlMatch[2]),
        day: Number(sqlMatch[3]),
        hour: Number(sqlMatch[4]),
        minute: Number(sqlMatch[5]),
        second: Number(sqlMatch[6]),
      },
      asUtc,
    );
    if (ms !== null) {
      return ms;
    }
  }

  // Fallback for ISO8601 strings (including synthetic gap markers)
  const isoMs = Date.parse(normalized);
  return Number.isFinite(isoMs) ? isoMs : null;
};

/**
 * Returns the Unix timestamp in milliseconds for a LibreLinkUp measurement.
 * Prefers `FactoryTimestamp` parsed as UTC so timestamps remain accurate across timezone travel.
 */
export const getMeasurementTimestampMs = (
  measurement: Pick<GlucoseData, "Timestamp"> & { FactoryTimestamp?: string },
): number => {
  const factoryUtcMs = parseLibreTimestamp(measurement.FactoryTimestamp, true);
  if (factoryUtcMs !== null) {
    return factoryUtcMs;
  }

  const localMs = parseLibreTimestamp(measurement.Timestamp, false);
  if (localMs !== null) {
    return localMs;
  }

  return Number.NaN;
};
