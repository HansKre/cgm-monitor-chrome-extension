import React from "react";
import { IconBase } from "./IconBase";

export const CloseIcon: React.FC = () => (
  <IconBase testId="close-icon">
    <line x1="6" y1="6" x2="18" y2="18" />
    <line x1="18" y1="6" x2="6" y2="18" />
  </IconBase>
);
