export const ALARM_NAME = "glucoseUpdate";
export const WATCHDOG_ALARM_NAME = "glucoseWatchdog";

const DATA_UPDATE_INTERVAL_MS = 5 * 60 * 1000; // CGM cloud sync updates every 5 minutes
const DATA_AVAILABILITY_BUFFER_MS = 10_000;
const MIN_DELAY_MS = 60_000;
const BACKOFF_DELAYS_MS = [30_000, 60_000, 120_000, 300_000]; // 30s, 1m, 2m, 5m
const WATCHDOG_PERIOD_MINUTES = 2;

const scheduleUpdateIn = async (delayMs: number): Promise<void> => {
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.alarms.create(ALARM_NAME, { delayInMinutes: delayMs / 60_000 });
};

/** Starts the recurring watchdog alarm; periodic alarms survive service-worker shutdowns. */
export const startWatchdog = async (): Promise<void> => {
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.alarms.create(WATCHDOG_ALARM_NAME, {
    periodInMinutes: WATCHDOG_PERIOD_MINUTES,
  });
  console.log(`Watchdog alarm (every ${WATCHDOG_PERIOD_MINUTES}m) initiated`);
};

export const stopAllAlarms = async (): Promise<void> => {
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.alarms.clear(WATCHDOG_ALARM_NAME);
};

export const isUpdateAlarmScheduled = async (): Promise<boolean> =>
  Boolean(await chrome.alarms.get(ALARM_NAME));

/** Schedules a retry with exponential backoff for the given (already incremented) failure count. */
export const scheduleRetry = async (failureCount: number): Promise<void> => {
  const delayIndex = Math.min(
    Math.max(failureCount - 1, 0),
    BACKOFF_DELAYS_MS.length - 1,
  );
  const delayMs = BACKOFF_DELAYS_MS[delayIndex];
  await scheduleUpdateIn(delayMs);
  console.log(
    `⚠️ Failure #${failureCount}. Scheduled retry in ${Math.round(delayMs / 1000)}s`,
  );
};

/** Schedules the next fetch shortly after the next reading should be available. */
export const scheduleNextUpdate = async (
  lastDataTimestampMs: number,
): Promise<void> => {
  if (!Number.isFinite(lastDataTimestampMs)) {
    await scheduleUpdateIn(MIN_DELAY_MS);
    console.log("📅 Scheduled fallback update in 1 minute");
    return;
  }

  const nextFetchTimeMs =
    lastDataTimestampMs + DATA_UPDATE_INTERVAL_MS + DATA_AVAILABILITY_BUFFER_MS;
  const delayMs = Math.max(nextFetchTimeMs - Date.now(), MIN_DELAY_MS);
  await scheduleUpdateIn(delayMs);
  console.log(
    `📅 Next glucose update scheduled in ${(delayMs / 60_000).toFixed(1)} minutes`,
  );
};

/** Reschedules a rate-limited update for the remaining wait time. */
export const scheduleAfterRateLimit = async (
  remainingMs: number,
): Promise<void> => {
  await scheduleUpdateIn(Math.max(remainingMs + 1000, 5000));
};
