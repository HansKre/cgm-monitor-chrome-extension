import React from "react";
import { formatDuration } from "../../utils/formatTime";
import { useTheme } from "../contexts/ThemeContext";
import { ChartIconButton } from "./ChartIconButton";
import { ShowLatestIcon } from "./icons/ShowLatestIcon";
import { ZoomInIcon } from "./icons/ZoomInIcon";
import { ZoomOutIcon } from "./icons/ZoomOutIcon";

type Props = {
  visibleDurationMs: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  isFollowingLatest: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onShowLatest: () => void;
};

export const ZoomControls: React.FC<Props> = ({
  visibleDurationMs,
  canZoomIn,
  canZoomOut,
  isFollowingLatest,
  onZoomIn,
  onZoomOut,
  onShowLatest,
}) => {
  const { themeColors } = useTheme();

  return (
    <div
      data-testid="zoom-controls"
      style={{ display: "flex", alignItems: "center", gap: "6px" }}
    >
      <span
        data-testid="zoom-duration-label"
        style={{
          fontSize: "12px",
          fontVariantNumeric: "tabular-nums",
          color: themeColors.text.secondary,
          minWidth: "48px",
        }}
      >
        {formatDuration(visibleDurationMs)}
      </span>
      <ChartIconButton
        testId="zoom-out-button"
        label="Zoom out"
        onClick={onZoomOut}
        disabled={!canZoomOut}
      >
        <ZoomOutIcon />
      </ChartIconButton>
      <ChartIconButton
        testId="zoom-in-button"
        label="Zoom in"
        onClick={onZoomIn}
        disabled={!canZoomIn}
      >
        <ZoomInIcon />
      </ChartIconButton>
      <ChartIconButton
        testId="show-latest-button"
        label="Show latest"
        onClick={onShowLatest}
        disabled={isFollowingLatest}
      >
        <ShowLatestIcon />
      </ChartIconButton>
    </div>
  );
};
