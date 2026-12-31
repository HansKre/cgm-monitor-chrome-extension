import React from "react";

type Props = {
  left: React.ReactNode;
  right?: React.ReactNode;
};

export const ChartToolbar: React.FC<Props> = ({ left, right }) => (
  <div
    data-testid="chart-toolbar"
    style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "8px",
      marginBottom: "8px",
    }}
  >
    {left}
    {right}
  </div>
);
