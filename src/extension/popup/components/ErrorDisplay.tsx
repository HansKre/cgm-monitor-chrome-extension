import React from "react";
import { useTheme } from "../contexts/ThemeContext";

type Props = {
  error?: string;
};

export const ErrorDisplay: React.FC<Props> = ({ error }) => {
  const { themeColors } = useTheme();
  if (!error) return null;

  return (
    <div
      data-testid="error-display"
      style={{
        fontSize: "13px",
        color: themeColors.text.error,
        fontWeight: "500",
        marginTop: "6px",
        padding: "6px 0",
        borderRadius: "4px",
      }}
    >
      Error: {error}
    </div>
  );
};
