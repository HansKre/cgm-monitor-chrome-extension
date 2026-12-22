import React from "react";
import { IconBase } from "./IconBase";

export const SpinnerIcon: React.FC = () => (
  <IconBase
    testId="spinner-icon"
    strokeWidth={2.5}
    style={{ animation: "button-spin 0.7s linear infinite" }}
  >
    <path d="M12 2a10 10 0 0 1 10 10" />
  </IconBase>
);
