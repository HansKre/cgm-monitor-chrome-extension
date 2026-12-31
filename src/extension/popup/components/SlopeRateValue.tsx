import React from "react";
import { useTheme } from "../contexts/ThemeContext";

type Props = {
  rate: string | null;
  caption: string;
};

export const SlopeRateValue: React.FC<Props> = ({ rate, caption }) => {
  const { themeColors } = useTheme();

  return (
    <div
      data-testid="slope-rate-value"
      style={{ display: "flex", alignItems: "baseline", gap: "3px" }}
    >
      <span
        style={{
          fontSize: "13px",
          fontWeight: 700,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {rate ?? "–"}
      </span>
      <span style={{ fontSize: "10.5px", color: themeColors.text.secondary }}>
        {caption}
      </span>
    </div>
  );
};
