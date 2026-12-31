import React from "react";
import { ChartIconButton } from "./ChartIconButton";
import { FitLineIcon } from "./icons/FitLineIcon";
import { RulerIcon } from "./icons/RulerIcon";

type Props = {
  isRulerActive: boolean;
  isPicking: boolean;
  onToggleRuler: () => void;
  onTogglePicker: () => void;
};

export const SlopeLineControls: React.FC<Props> = ({
  isRulerActive,
  isPicking,
  onToggleRuler,
  onTogglePicker,
}) => (
  <div
    data-testid="slope-line-controls"
    style={{ display: "flex", alignItems: "center", gap: "6px" }}
  >
    <ChartIconButton
      testId="ruler-button"
      label={isRulerActive ? "Remove slope line" : "Add slope line"}
      onClick={onToggleRuler}
      active={isRulerActive}
    >
      <RulerIcon />
    </ChartIconButton>
    <ChartIconButton
      testId="fit-line-button"
      label={isPicking ? "Cancel fit" : "Fit line between two readings"}
      onClick={onTogglePicker}
      active={isPicking}
    >
      <FitLineIcon />
    </ChartIconButton>
  </div>
);
