import React, { useEffect, useRef, useState } from "react";
import { useTheme } from "../contexts/ThemeContext";

type Props = {
  onExport: () => Promise<void>;
  disabled?: boolean;
};

type ExportState = "idle" | "exporting" | "saved" | "error";

const FEEDBACK_RESET_DELAY_MS = 1800;

export const ExportChartButton: React.FC<Props> = ({
  onExport,
  disabled = false,
}) => {
  const { themeColors } = useTheme();
  const [exportState, setExportState] = useState<ExportState>("idle");
  const [isHovered, setIsHovered] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleReset = () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setExportState("idle");
      resetTimerRef.current = null;
    }, FEEDBACK_RESET_DELAY_MS);
  };

  const handleClick = async () => {
    if (disabled || exportState === "exporting") {
      return;
    }

    setExportState("exporting");
    try {
      await onExport();
      setExportState("saved");
      scheduleReset();
    } catch (error) {
      console.error("Failed to export glucose chart as PNG:", error);
      setExportState("error");
      scheduleReset();
    }
  };

  const isDisabled = disabled || exportState === "exporting";

  let borderColor: string = themeColors.border.primary;
  let textColor: string = isHovered
    ? themeColors.text.primary
    : themeColors.text.secondary;
  let label = "Export PNG";

  if (exportState === "exporting") {
    label = "Exporting...";
  } else if (exportState === "saved") {
    borderColor = themeColors.text.success;
    textColor = themeColors.text.success;
    label = "Saved";
  } else if (exportState === "error") {
    borderColor = themeColors.text.error;
    textColor = themeColors.text.error;
    label = "Failed";
  }

  return (
    <button
      data-testid="export-chart-button"
      type="button"
      onClick={handleClick}
      disabled={isDisabled}
      aria-label="Export glucose chart as PNG"
      title="Download doctor-ready PNG report"
      style={{
        background:
          isHovered && !isDisabled && exportState === "idle"
            ? themeColors.interactive.hover
            : "transparent",
        border: `1px solid ${borderColor}`,
        color: textColor,
        padding: "4px 10px",
        borderRadius: "14px",
        cursor: isDisabled ? "not-allowed" : "pointer",
        fontSize: "11.5px",
        fontWeight: 500,
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        opacity: disabled ? 0.5 : exportState === "exporting" ? 0.7 : 1,
        transition: "all 0.2s ease",
        whiteSpace: "nowrap",
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {exportState === "idle" && (
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      )}
      {exportState === "exporting" && (
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
          style={{ animation: "button-spin 0.7s linear infinite" }}
        >
          <path d="M12 2a10 10 0 0 1 10 10" />
        </svg>
      )}
      {exportState === "saved" && (
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
      {exportState === "error" && (
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      )}
      {label}
    </button>
  );
};
