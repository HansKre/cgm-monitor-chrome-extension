import { useCallback, useEffect, useState } from "react";
import { ChromeStorage } from "../../utils/storage";
import { DEFAULT_RISE_CONFIG, clampRiseConfig } from "../utils/riseDetection";
import type { RiseDetectionConfig } from "../utils/riseDetection";

/** Loads, persists, and live-syncs rise detection threshold settings. */
export const useRiseSettings = () => {
  const [config, setConfig] =
    useState<RiseDetectionConfig>(DEFAULT_RISE_CONFIG);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const stored = await ChromeStorage.get([
          "riseBaselineRatePer10Min",
          "riseDeviationThresholdPercent",
        ]);
        if (!active) return;
        setConfig(
          clampRiseConfig({
            baselineRatePer10Min: stored.riseBaselineRatePer10Min,
            deviationThresholdPercent: stored.riseDeviationThresholdPercent,
          }),
        );
      } catch (error) {
        console.error("Failed to load rise detection settings:", error);
      }
    };
    load();

    const handleChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local") return;
      if (
        "riseBaselineRatePer10Min" in changes ||
        "riseDeviationThresholdPercent" in changes
      ) {
        load();
      }
    };

    chrome.storage?.onChanged?.addListener(handleChange);
    return () => {
      active = false;
      chrome.storage?.onChanged?.removeListener(handleChange);
    };
  }, []);

  const update = useCallback((partial: Partial<RiseDetectionConfig>) => {
    setConfig((prev) => {
      const next = clampRiseConfig({ ...prev, ...partial });
      ChromeStorage.set({
        riseBaselineRatePer10Min: next.baselineRatePer10Min,
        riseDeviationThresholdPercent: next.deviationThresholdPercent,
      }).catch((error) => {
        console.error("Failed to save rise detection settings:", error);
      });
      return next;
    });
  }, []);

  const setBaselineRate = useCallback(
    (baselineRatePer10Min: number) => update({ baselineRatePer10Min }),
    [update],
  );

  const setDeviationThreshold = useCallback(
    (deviationThresholdPercent: number) =>
      update({ deviationThresholdPercent }),
    [update],
  );

  const resetDefaults = useCallback(
    () => update(DEFAULT_RISE_CONFIG),
    [update],
  );

  return { config, setBaselineRate, setDeviationThreshold, resetDefaults };
};
