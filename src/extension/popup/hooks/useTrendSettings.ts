import { useCallback, useEffect, useState } from "react";
import { ChromeStorage } from "../../utils/storage";
import {
  DEFAULT_TREND_CONFIG,
  clampTrendConfig,
} from "../utils/trendDetection";
import type { TrendDetectionConfig } from "../utils/trendDetection";

/** Loads, persists, and live-syncs trend detection threshold settings. */
export const useTrendSettings = () => {
  const [config, setConfig] =
    useState<TrendDetectionConfig>(DEFAULT_TREND_CONFIG);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const stored = await ChromeStorage.get([
          "riseBaselineRatePer10Min",
          "fallBaselineRatePer10Min",
          "riseDeviationThresholdPercent",
        ]);
        if (!active) return;
        setConfig(
          clampTrendConfig({
            riseBaselineRatePer10Min: stored.riseBaselineRatePer10Min,
            fallBaselineRatePer10Min: stored.fallBaselineRatePer10Min,
            deviationThresholdPercent: stored.riseDeviationThresholdPercent,
          }),
        );
      } catch (error) {
        console.error("Failed to load trend detection settings:", error);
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
        "fallBaselineRatePer10Min" in changes ||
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

  const update = useCallback((partial: Partial<TrendDetectionConfig>) => {
    setConfig((prev) => {
      const next = clampTrendConfig({ ...prev, ...partial });
      ChromeStorage.set({
        riseBaselineRatePer10Min: next.riseBaselineRatePer10Min,
        fallBaselineRatePer10Min: next.fallBaselineRatePer10Min,
        riseDeviationThresholdPercent: next.deviationThresholdPercent,
      }).catch((error) => {
        console.error("Failed to save trend detection settings:", error);
      });
      return next;
    });
  }, []);

  const setRiseBaselineRate = useCallback(
    (riseBaselineRatePer10Min: number) => update({ riseBaselineRatePer10Min }),
    [update],
  );

  const setFallBaselineRate = useCallback(
    (fallBaselineRatePer10Min: number) => update({ fallBaselineRatePer10Min }),
    [update],
  );

  const setDeviationThreshold = useCallback(
    (deviationThresholdPercent: number) =>
      update({ deviationThresholdPercent }),
    [update],
  );

  const resetDefaults = useCallback(
    () => update(DEFAULT_TREND_CONFIG),
    [update],
  );

  return {
    config,
    setRiseBaselineRate,
    setFallBaselineRate,
    setDeviationThreshold,
    resetDefaults,
  };
};
