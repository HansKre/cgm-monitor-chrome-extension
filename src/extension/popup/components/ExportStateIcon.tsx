import React from "react";
import { AlertIcon } from "./icons/AlertIcon";
import { CheckIcon } from "./icons/CheckIcon";
import { DownloadIcon } from "./icons/DownloadIcon";
import { SpinnerIcon } from "./icons/SpinnerIcon";

export type ExportState = "idle" | "exporting" | "saved" | "error";

type Props = {
  state: ExportState;
};

const ICONS: Record<ExportState, React.FC> = {
  idle: DownloadIcon,
  exporting: SpinnerIcon,
  saved: CheckIcon,
  error: AlertIcon,
};

export const ExportStateIcon: React.FC<Props> = ({ state }) => {
  const Icon = ICONS[state];
  return <Icon />;
};
