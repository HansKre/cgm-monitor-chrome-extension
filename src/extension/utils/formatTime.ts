/** Formats a date as 24h "HH:MM". */
export const formatTime24h = (date: Date): string =>
  date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** Formats a date as 24h "HH:MM:SS". */
export const formatTime24hWithSeconds = (date: Date): string =>
  date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

/** Formats a duration as "45m", "3h" or "3h 30m", rounded to 5 minutes. */
export const formatDuration = (ms: number): string => {
  const totalMinutes = Math.round(ms / 300_000) * 5;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
};
