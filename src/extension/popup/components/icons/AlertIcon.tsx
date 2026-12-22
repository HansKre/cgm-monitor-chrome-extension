import React from "react";
import { IconBase } from "./IconBase";

export const AlertIcon: React.FC = () => (
  <IconBase testId="alert-icon">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </IconBase>
);
