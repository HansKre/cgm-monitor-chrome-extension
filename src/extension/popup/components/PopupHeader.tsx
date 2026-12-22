import React from "react";

export const PopupHeader: React.FC = () => (
  <div data-testid="popup-header" className="header">
    <h1>
      <img
        src="../icons/icon128.png"
        alt=""
        width="24"
        height="24"
        style={{ verticalAlign: "middle", marginRight: "8px" }}
      />{" "}
      CGM Glucose Monitor
    </h1>
  </div>
);
