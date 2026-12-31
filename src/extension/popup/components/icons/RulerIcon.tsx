import React from "react";
import { IconBase } from "./IconBase";

export const RulerIcon: React.FC = () => (
  <IconBase testId="ruler-icon" size={15}>
    <line x1="5" y1="19" x2="19" y2="5" strokeDasharray="3 3" />
    <circle cx="5" cy="19" r="2" />
    <circle cx="19" cy="5" r="2" />
  </IconBase>
);
