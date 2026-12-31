export type RegressionPoint = { x: number; y: number };

export type RegressionResult = { slope: number; intercept: number };

/**
 * Ordinary least-squares fit `y = slope * x + intercept`.
 * Returns null without points; a flat line through the mean when all x are equal.
 */
export const linearRegression = (
  points: RegressionPoint[],
): RegressionResult | null => {
  const n = points.length;
  if (n === 0) return null;

  const meanX = points.reduce((sum, p) => sum + p.x, 0) / n;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / n;
  const covariance = points.reduce(
    (sum, p) => sum + (p.x - meanX) * (p.y - meanY),
    0,
  );
  const variance = points.reduce((sum, p) => sum + (p.x - meanX) ** 2, 0);
  const slope = variance === 0 ? 0 : covariance / variance;

  return { slope, intercept: meanY - slope * meanX };
};
