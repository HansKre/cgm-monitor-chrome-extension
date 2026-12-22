import { toErrorMessage } from "../utils/errors";
import { GlucoseService } from "./glucoseService";
import { createMessageListener } from "./messageRouter";
import { ALARM_NAME, WATCHDOG_ALARM_NAME } from "./scheduler";

const glucoseService = new GlucoseService();

chrome.runtime.onInstalled.addListener(() => {
  glucoseService.initialize();
});

chrome.runtime.onStartup.addListener(() => {
  glucoseService.initialize();
});

chrome.runtime.onMessage.addListener(createMessageListener(glucoseService));

chrome.alarms.onAlarm.addListener(async (alarm) => {
  try {
    if (alarm.name === ALARM_NAME) {
      console.log("⏰ Glucose update alarm triggered");
      await glucoseService.updateGlucoseData();
    } else if (alarm.name === WATCHDOG_ALARM_NAME) {
      await glucoseService.handleWatchdog();
    }
  } catch (error) {
    console.error(`❌ Alarm "${alarm.name}" failed: ${toErrorMessage(error)}`);
  }
});
