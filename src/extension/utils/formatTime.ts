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
