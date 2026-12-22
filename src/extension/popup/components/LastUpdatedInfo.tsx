import React from "react";
import { formatTime24hWithSeconds } from "../../utils/formatTime";
import { useTheme } from "../contexts/ThemeContext";

type Props = {
  lastUpdate?: number;
  isStale?: boolean;
  isAutoHealing?: boolean;
};

export const LastUpdatedInfo: React.FC<Props> = ({
  lastUpdate,
  isStale = false,
  isAutoHealing = false,
}) => {
  const { themeColors } = useTheme();
  let statusSuffix = "";
  if (isAutoHealing) {
    statusSuffix = " (Auto-recovering...)";
  } else if (isStale) {
    statusSuffix = " (Stale)";
  }

  return (
    <div
      data-testid="last-updated-info"
      style={{
        fontSize: "14px",
        color: themeColors.text.secondary,
        opacity: isStale ? 0.8 : 1,
        fontWeight: "normal",
      }}
    >
      {lastUpdate
        ? `Last updated: ${formatTime24hWithSeconds(new Date(lastUpdate))}${statusSuffix}`
        : "Loading..."}
    </div>
  );
};
