import React from "react";
import { useTheme } from "../contexts/ThemeContext";

type Props = {
  action?: React.ReactNode;
};

export const ChartTitle: React.FC<Props> = ({ action }) => {
  const { themeColors } = useTheme();

  return (
    <div
      data-testid="chart-title-row"
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "16px",
        gap: "8px",
      }}
    >
      <h3
        data-testid="chart-title"
        style={{
          fontSize: "18px",
          fontWeight: "600",
          color: themeColors.text.primary,
          margin: 0,
        }}
      >
        Glucose Trends
      </h3>
      {action}
    </div>
  );
};
