import React from "react";
import { IconBase } from "./IconBase";

export const ShowLatestIcon: React.FC = () => (
  <IconBase testId="show-latest-icon" size={15}>
    <line x1="3" y1="12" x2="17" y2="12" />
    <polyline points="11 6 17 12 11 18" />
    <line x1="21" y1="5" x2="21" y2="19" />
  </IconBase>
);
