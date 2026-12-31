import React from "react";
import { useTheme } from "../contexts/ThemeContext";
import { ChartInfoBar } from "./ChartInfoBar";
import { FitLineIcon } from "./icons/FitLineIcon";

type Props = {
  pickedCount: number;
  onCancel: () => void;
};

/** Guides the two clicks that define the fit range. */
export const PointPickerHint: React.FC<Props> = ({ pickedCount, onCancel }) => {
  const { themeColors } = useTheme();

  return (
    <ChartInfoBar
      testId="point-picker-hint"
      closeLabel="Cancel fit"
      onClose={onCancel}
    >
      <span style={{ color: themeColors.interactive.primary, display: "flex" }}>
        <FitLineIcon />
      </span>
      <span>
        {pickedCount === 0
          ? "Click the start point on the curve"
          : "Click the end point on the curve"}
      </span>
      <span style={{ color: themeColors.text.secondary }}>
        {pickedCount + 1}/2
      </span>
    </ChartInfoBar>
  );
};
