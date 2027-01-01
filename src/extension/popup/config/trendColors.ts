/** Colors for detected trends: measured line/rate (purple) and expected baseline (cyan). */
export const getTrendColors = (theme: "light" | "dark") =>
  theme === "dark"
    ? { measured: "#a78bfa", reference: "#22d3ee" }
    : { measured: "#7c3aed", reference: "#0891b2" };
