const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const resolveCompiled = (relativeCandidates) => {
  for (const rel of relativeCandidates) {
    const fullPath = path.join(__dirname, "..", ".test-dist", rel);
    if (fs.existsSync(fullPath)) {
      return require(fullPath);
    }
  }
  throw new Error(
    `Could not locate compiled module from: ${relativeCandidates.join(", ")}`,
  );
};

const { TIR_RANGE } = resolveCompiled([
  "extension/config/glucoseConfig.js",
  "config/glucoseConfig.js",
]);
const {
  calculateChartSummaryStats,
  formatExportDateRange,
  formatExportTimestamp,
  buildExportFilename,
  remapDarkColorToLight,
} = resolveCompiled([
  "popup/utils/chartExportUtils.js",
  "extension/popup/utils/chartExportUtils.js",
  "src/extension/popup/utils/chartExportUtils.js",
  "chartExportUtils.js",
]);

const makeReading = (factoryTimestamp, value) => ({
  FactoryTimestamp: factoryTimestamp,
  Timestamp: factoryTimestamp,
  type: 1,
  ValueInMgPerDl: value,
  MeasurementColor: 1,
  GlucoseUnits: 1,
  Value: value,
  isHigh: value > 180,
  isLow: value < 70,
});

test("calculateChartSummaryStats returns null for empty input", () => {
  assert.equal(calculateChartSummaryStats([]), null);
});

test("calculateChartSummaryStats computes stats on unsorted readings with inclusive TIR bounds", () => {
  const readings = [
    makeReading("12/19/2026 10:00:00 AM", 181), // out of range
    makeReading("12/19/2026 08:00:00 AM", 70), // in range (lower bound)
    makeReading("12/19/2026 09:00:00 AM", 180), // in range (upper bound)
    makeReading("12/19/2026 07:00:00 AM", 69), // out of range
    makeReading("12/19/2026 09:30:00 AM", 125), // in range
  ];

  const stats = calculateChartSummaryStats(readings);
  assert.ok(stats !== null);
  assert.equal(TIR_RANGE.min, 70);
  assert.equal(TIR_RANGE.max, 180);
  assert.equal(stats.count, 5);
  assert.equal(stats.min, 69);
  assert.equal(stats.max, 181);
  assert.equal(stats.average, Math.round((181 + 70 + 180 + 69 + 125) / 5));
  assert.equal(stats.timeInRangePercent, 60);
  assert.equal(stats.startTimestampMs, Date.UTC(2026, 11, 19, 7, 0, 0));
  assert.equal(stats.endTimestampMs, Date.UTC(2026, 11, 19, 10, 0, 0));
});

test("calculateChartSummaryStats handles a single reading", () => {
  const reading = makeReading("12/19/2026 12:15:00 PM", 142);
  const stats = calculateChartSummaryStats([reading]);
  assert.ok(stats !== null);
  assert.equal(stats.count, 1);
  assert.equal(stats.average, 142);
  assert.equal(stats.min, 142);
  assert.equal(stats.max, 142);
  assert.equal(stats.timeInRangePercent, 100);
  assert.equal(stats.startTimestampMs, stats.endTimestampMs);
});

test("formatExportDateRange handles same-day, cross-day, and single timestamps", () => {
  const single = new Date(2026, 11, 19, 18, 15, 0).getTime();
  const sameDayStart = new Date(2026, 11, 19, 7, 3, 0).getTime();
  const sameDayEnd = new Date(2026, 11, 19, 18, 15, 0).getTime();
  const prevDay = new Date(2026, 11, 18, 22, 15, 0).getTime();

  const singleFormatted = formatExportDateRange(single, single);
  assert.ok(singleFormatted.includes("Dec 19, 2026"));
  assert.ok(singleFormatted.includes("18:15"));
  assert.ok(!singleFormatted.includes("–"));

  const sameDayFormatted = formatExportDateRange(sameDayStart, sameDayEnd);
  assert.ok(sameDayFormatted.includes("Dec 19, 2026"));
  assert.ok(sameDayFormatted.includes("07:03"));
  assert.ok(sameDayFormatted.includes("18:15"));
  assert.ok(sameDayFormatted.includes("–"));

  const crossDayFormatted = formatExportDateRange(prevDay, sameDayEnd);
  assert.ok(crossDayFormatted.includes("Dec 18"));
  assert.ok(crossDayFormatted.includes("22:15"));
  assert.ok(crossDayFormatted.includes("Dec 19, 2026"));
  assert.ok(crossDayFormatted.includes("18:15"));
  assert.ok(crossDayFormatted.includes("–"));

  const footerTs = formatExportTimestamp(sameDayEnd);
  assert.ok(footerTs.includes("Dec 19, 2026"));
  assert.ok(footerTs.includes("18:15"));
});

test("buildExportFilename produces safe zero-padded local timestamp filename", () => {
  const ts = new Date(2026, 0, 5, 9, 4, 30).getTime();
  const filename = buildExportFilename(ts);
  assert.equal(filename, "cgm-glucose-2026-01-05_09-04.png");
  assert.match(filename, /^cgm-glucose-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.png$/);
});

test("remapDarkColorToLight maps text and stroke colors by role without collisions", () => {
  // Text role
  assert.equal(remapDarkColorToLight("#cccccc", "text"), "#666666");
  assert.equal(remapDarkColorToLight("#ccc", "text"), "#666666");
  assert.equal(remapDarkColorToLight("rgb(204, 204, 204)", "text"), "#666666");
  assert.equal(remapDarkColorToLight("#ffffff", "text"), "#333333");
  assert.equal(remapDarkColorToLight("rgb(255, 255, 255)", "text"), "#333333");
  assert.equal(remapDarkColorToLight("#666666", "text"), "#666666");
  assert.equal(remapDarkColorToLight("#4caf50", "text"), "#4caf50");

  // Stroke role
  assert.equal(remapDarkColorToLight("#404040", "stroke"), "#f0f0f0");
  assert.equal(remapDarkColorToLight("#666666", "stroke"), "#cccccc");
  assert.equal(remapDarkColorToLight("#666", "stroke"), "#cccccc");
  assert.equal(
    remapDarkColorToLight("rgb(102, 102, 102)", "stroke"),
    "#cccccc",
  );
  assert.equal(remapDarkColorToLight("#888888", "stroke"), "#999999");

  // Preserve glucose medical zone colors
  assert.equal(remapDarkColorToLight("#4caf50", "stroke"), "#4caf50");
  assert.equal(remapDarkColorToLight("#ff9800", "stroke"), "#ff9800");
  assert.equal(remapDarkColorToLight("#f44336", "stroke"), "#f44336");
  assert.equal(remapDarkColorToLight("#8b0000", "stroke"), "#8b0000");

  // Unknown strings pass through untouched
  assert.equal(remapDarkColorToLight("none", "stroke"), "none");
});
