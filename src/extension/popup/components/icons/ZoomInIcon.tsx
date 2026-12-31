import React from "react";
import { IconBase } from "./IconBase";

export const ZoomInIcon: React.FC = () => (
  <IconBase testId="zoom-in-icon" size={15}>
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16" y2="16" />
    <line x1="11" y1="8" x2="11" y2="14" />
    <line x1="8" y1="11" x2="14" y2="11" />
  </IconBase>
);
