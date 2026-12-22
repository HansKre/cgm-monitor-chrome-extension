import { useCallback, useEffect, useRef, useState } from "react";
import { sendMessage } from "../../messages";
import type { StoredGlucoseSnapshot } from "../../utils/storage";

export type StoredGlucoseData = StoredGlucoseSnapshot;

const REFRESH_INTERVAL_MS = 60_000;

export const useGlucoseData = (currentTab: string | null) => {
  const [glucoseData, setGlucoseData] = useState<StoredGlucoseData>({
    isStale: false,
  });
  const [loading, setLoading] = useState(true);
  const [isAutoHealing, setIsAutoHealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Prevents overlapping loads/updates (interval tick during an auto-heal, double clicks)
  const requestInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const forceUpdate = useCallback(async (isHealing: boolean = false) => {
    if (requestInFlightRef.current) {
      return;
    }
    requestInFlightRef.current = true;
    setLoading(true);
    setIsAutoHealing(isHealing);

    const response = await sendMessage({ type: "FORCE_UPDATE" });

    requestInFlightRef.current = false;
    if (!mountedRef.current) {
      return;
    }
    if (response.success) {
      setGlucoseData(response.data);
      setError(null);
    } else {
      setError(response.error || "Failed to update glucose data");
    }
    setLoading(false);
    setIsAutoHealing(false);
  }, []);

  const loadGlucoseData = useCallback(async () => {
    if (requestInFlightRef.current) {
      return;
    }
    requestInFlightRef.current = true;

    const response = await sendMessage({ type: "GET_GLUCOSE_DATA" });

    requestInFlightRef.current = false;
    if (!mountedRef.current) {
      return;
    }
    if (!response.success) {
      setError(
        "No glucose data available. Please configure your credentials in Settings.",
      );
      setLoading(false);
      return;
    }

    setGlucoseData(response.data);
    setError(null);

    if (response.data.isStale) {
      console.log("🩺 Stale data detected. Initiating auto-healing...");
      await forceUpdate(true);
      return;
    }
    setLoading(false);
  }, [forceUpdate]);

  useEffect(() => {
    if (currentTab !== "graph") {
      setLoading(false);
      return;
    }

    setLoading(true);
    loadGlucoseData();
    const interval = setInterval(loadGlucoseData, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [currentTab, loadGlucoseData]);

  return {
    glucoseData,
    loading,
    isAutoHealing,
    error,
    forceUpdate: () => forceUpdate(false),
  };
};
