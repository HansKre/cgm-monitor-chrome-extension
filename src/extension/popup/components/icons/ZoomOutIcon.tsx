import React from "react";
import { IconBase } from "./IconBase";

export const ZoomOutIcon: React.FC = () => (
  <IconBase testId="zoom-out-icon" size={15}>
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16" y2="16" />
    <line x1="8" y1="11" x2="14" y2="11" />
  </IconBase>
);
