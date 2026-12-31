import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { CloseIcon } from "./icons/CloseIcon";

type Props = {
  testId: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
};

/** Accent-tinted bar below the chart with a close button. */
export const ChartInfoBar: React.FC<Props> = ({
  testId,
  closeLabel,
  onClose,
  children,
}) => {
  const { themeColors } = useTheme();
  const accent = themeColors.interactive.primary;

  return (
    <div
      data-testid={testId}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "4px 6px 4px 10px",
        borderRadius: "10px",
        background: `${accent}1a`,
        color: themeColors.text.primary,
        fontSize: "12px",
      }}
    >
      {children}
      <button
        data-testid={`${testId}-close`}
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        title={closeLabel}
        style={{
          marginLeft: "auto",
          background: "transparent",
          border: "none",
          color: themeColors.text.secondary,
          cursor: "pointer",
          display: "inline-flex",
          padding: "2px",
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
};
