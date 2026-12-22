import React from "react";

type Props = {
  testId: string;
  size?: number;
  strokeWidth?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
};

export const IconBase: React.FC<Props> = ({
  testId,
  size = 13,
  strokeWidth = 2,
  style,
  children,
}) => (
  <svg
    data-testid={testId}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={style}
  >
    {children}
  </svg>
);
