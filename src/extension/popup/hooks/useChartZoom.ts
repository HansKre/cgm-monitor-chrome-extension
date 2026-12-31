import { useCallback, useState } from "react";
import { CHART_ZOOM } from "../../config/glucoseConfig";
import {
  INITIAL_ZOOM,
  isFullyZoomedIn,
  isFullyZoomedOut,
  panBy,
  resolveWindow,
  zoomBy,
} from "../utils/chartZoom";
import type { TimeRange, ZoomState } from "../utils/chartZoom";

/** Zoom/scroll state of the chart's visible window within `domain`. */
export const useChartZoom = (domain: TimeRange) => {
  const [zoom, setZoom] = useState<ZoomState>(INITIAL_ZOOM);

  const zoomAt = useCallback(
    (factor: number, anchor?: number) =>
      setZoom((current) => zoomBy(current, domain, factor, anchor)),
    [domain],
  );

  const scroll = useCallback(
    (deltaMs: number) => setZoom((current) => panBy(current, domain, deltaMs)),
    [domain],
  );

  return {
    visibleWindow: resolveWindow(zoom, domain),
    canZoomIn: !isFullyZoomedIn(zoom, domain),
    canZoomOut: !isFullyZoomedOut(zoom, domain),
    isFollowingLatest: zoom.start === null,
    zoomIn: () => zoomAt(CHART_ZOOM.buttonFactor),
    zoomOut: () => zoomAt(1 / CHART_ZOOM.buttonFactor),
    showLatest: () => setZoom((current) => ({ ...current, start: null })),
    zoomAt,
    scroll,
  };
};
