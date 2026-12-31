import React from "react";
import { useTheme } from "../contexts/ThemeContext";

type Props = {
  testId: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
};

export const ChartIconButton: React.FC<Props> = ({
  testId,
  label,
  onClick,
  disabled = false,
  active = false,
  children,
}) => {
  const { themeColors } = useTheme();
  const accent = themeColors.interactive.primary;

  return (
    <button
      data-testid={testId}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      style={{
        background: active ? `${accent}22` : "transparent",
        border: `1px solid ${active ? accent : themeColors.border.primary}`,
        color: active ? accent : themeColors.text.secondary,
        width: "28px",
        height: "26px",
        borderRadius: "13px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 0,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        transition: "all 0.2s ease",
      }}
    >
      {children}
    </button>
  );
};
