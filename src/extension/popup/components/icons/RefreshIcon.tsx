import React from "react";
import { IconBase } from "./IconBase";

type Props = {
  spinning: boolean;
};

export const RefreshIcon: React.FC<Props> = ({ spinning }) => (
  <IconBase
    testId="refresh-icon"
    size={14}
    style={{
      transform: spinning ? "rotate(360deg)" : "rotate(0deg)",
      transition: "transform 0.6s ease-in-out",
    }}
  >
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="m20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" />
  </IconBase>
);
