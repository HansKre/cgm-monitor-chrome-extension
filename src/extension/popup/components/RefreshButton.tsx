import React from "react";
import { GLUCOSE_COLORS } from "../../config/glucoseConfig";
import { useTheme } from "../contexts/ThemeContext";
import { RefreshIcon } from "./icons/RefreshIcon";

type Props = {
  loading: boolean;
  onRefresh: () => void;
};

export const RefreshButton: React.FC<Props> = ({ loading, onRefresh }) => {
  const { themeColors } = useTheme();

  return (
    <button
      data-testid="refresh-button"
      onClick={onRefresh}
      disabled={loading}
      style={{
        background: "none",
        border: `2px solid ${GLUCOSE_COLORS.NORMAL}`,
        color: GLUCOSE_COLORS.NORMAL,
        padding: "8px 16px",
        borderRadius: "20px",
        cursor: loading ? "not-allowed" : "pointer",
        fontSize: "14px",
        fontWeight: "500",
        display: "flex",
        alignItems: "center",
        alignSelf: "end",
        gap: "6px",
        opacity: loading ? 0.6 : 1,
        transition: "all 0.2s ease",
      }}
      onMouseEnter={(e) => {
        if (!loading) {
          e.currentTarget.style.backgroundColor = themeColors.interactive.hover;
          e.currentTarget.style.color = themeColors.text.primary;
        }
      }}
      onMouseLeave={(e) => {
        if (!loading) {
          e.currentTarget.style.backgroundColor = "transparent";
          e.currentTarget.style.color = GLUCOSE_COLORS.NORMAL;
        }
      }}
    >
      <RefreshIcon spinning={loading} />
      Refresh
    </button>
  );
};
