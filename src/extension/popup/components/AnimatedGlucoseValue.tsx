import React, { useState } from "react";
import { AnimatedCounter } from "react-animated-counter";
import { getGlucoseStatus, STALE_COLORS } from "../../config/glucoseConfig";
import { useTheme } from "../contexts/ThemeContext";
import {
  formatDelta,
  getTrendArrowLabel,
  getTrendArrowSymbol,
} from "../../utils/trendUtils";

type Props = {
  value?: number;
  isStale?: boolean;
  trendArrow?: number;
  delta?: number | null;
};

export const AnimatedGlucoseValue: React.FC<Props> = ({
  value,
  isStale = false,
  trendArrow,
  delta = null,
}) => {
  const { themeColors } = useTheme();
  const [animationKey, setAnimationKey] = useState(0);
  const status = value ? getGlucoseStatus(value) : null;
  const neutralColor = themeColors.text.secondary;
  const statusColor = status?.color ?? neutralColor;
  const activeColor = isStale ? STALE_COLORS.background : statusColor;

  const handleDigitsClick = () => {
    setAnimationKey((prev) => prev + 1);
  };

  return (
    <div
      data-testid="animated-glucose-value"
      style={{
        display: "flex",
        alignItems: "flex-end",
        fontWeight: "bold",
        color: activeColor,
        lineHeight: "1",
        marginBottom: "-2px",
        cursor: "pointer",
        userSelect: "none",
      }}
      onClick={handleDigitsClick}
    >
      {value ? (
        <AnimatedCounter
          key={animationKey}
          value={value}
          fontSize="52px"
          decimalPrecision={0}
          color={activeColor}
          incrementColor={statusColor}
          decrementColor={statusColor}
          containerStyles={{
            fontFamily: "monospace",
          }}
        />
      ) : (
        "--"
      )}
      {value !== undefined && (
        <span
          data-testid="glucose-trend-arrow"
          title={getTrendArrowLabel(trendArrow)}
          style={{
            fontSize: "34px",
            lineHeight: "46px",
            fontWeight: "bold",
            marginLeft: "4px",
            color: activeColor,
          }}
        >
          {getTrendArrowSymbol(trendArrow)}
        </span>
      )}
      <div
        data-testid="glucose-value-meta"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          marginLeft: "6px",
          paddingBottom: "5px",
          lineHeight: "1.1",
        }}
      >
        {value !== undefined && delta !== null && delta !== undefined && (
          <span
            data-testid="glucose-delta"
            style={{
              fontSize: "16px",
              fontWeight: "bold",
              fontFamily: "monospace",
              color: activeColor,
            }}
          >
            {formatDelta(delta)}
          </span>
        )}
        <span
          data-testid="glucose-unit"
          style={{
            fontSize: "15px",
            fontWeight: "normal",
            color: activeColor,
            opacity: 0.85,
          }}
        >
          mg/dL
        </span>
      </div>
    </div>
  );
};
