import React from "react";
import { IconBase } from "./IconBase";

export const FitLineIcon: React.FC = () => (
  <IconBase testId="fit-line-icon" size={15}>
    <line x1="3" y1="19" x2="21" y2="6" />
    <circle cx="6" cy="14" r="1.5" />
    <circle cx="12" cy="15" r="1.5" />
    <circle cx="15" cy="7" r="1.5" />
    <circle cx="19" cy="11" r="1.5" />
  </IconBase>
);
