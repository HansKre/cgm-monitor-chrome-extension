import React from "react";
import { IconBase } from "./IconBase";

type Props = {
  /** Clockwise rotation in degrees; 0 points right. */
  rotation: number;
};

export const TrendArrowIcon: React.FC<Props> = ({ rotation }) => (
  <IconBase
    testId="trend-arrow-icon"
    size={18}
    strokeWidth={2.5}
    style={{
      transform: `rotate(${rotation}deg)`,
      transition: "transform 0.2s",
    }}
  >
    <line x1="4" y1="12" x2="20" y2="12" />
    <polyline points="14 6 20 12 14 18" />
  </IconBase>
);
