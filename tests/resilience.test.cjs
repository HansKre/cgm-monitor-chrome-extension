const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const resolveCompiled = (fileName) => {
  const candidates = [
    path.join(__dirname, "..", ".test-dist", "extension", "utils", fileName),
    path.join(
      __dirname,
      "..",
      ".test-dist",
      "src",
      "extension",
      "utils",
      fileName,
    ),
    path.join(__dirname, "..", ".test-dist", fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return require(candidate);
    }
  }
  throw new Error(`Could not locate compiled module ${fileName}`);
};

const { parseLibreTimestamp, getMeasurementTimestampMs } =
  resolveCompiled("timestampUtils.js");
const {
  getTrendArrowSymbol,
  calculateDelta,
  formatDelta,
  calculateTrendArrowFromHistory,
  resolveTrendArrow,
  getLatestReading,
} = resolveCompiled("trendUtils.js");
const { inspectApiStatusEnvelope, buildNoMeasurementDetail } = resolveCompiled(
  "libreApiResilience.js",
);

const makeReading = (overrides = {}) => ({
  FactoryTimestamp: "12/19/2026 11:30:00 AM",
  Timestamp: "12/19/2026 12:30:00 PM",
  type: 1,
  ValueInMgPerDl: 120,
  TrendArrow: 3,
  MeasurementColor: 1,
  GlucoseUnits: 1,
  Value: 120,
  isHigh: false,
  isLow: false,
  ...overrides,
});

test("getMeasurementTimestampMs prefers FactoryTimestamp as UTC", () => {
  const reading = makeReading({
    FactoryTimestamp: "12/19/2026 11:30:00 AM",
    Timestamp: "12/19/2026 12:30:00 PM",
  });
  const expectedUtc = Date.UTC(2026, 11, 19, 11, 30, 0);
  assert.equal(getMeasurementTimestampMs(reading), expectedUtc);
});

test("parseLibreTimestamp handles narrow spaces, EU dots, d/M/yyyy, SQL, and ISO", () => {
  assert.ok(parseLibreTimestamp("12/19/2026 1:15:00\u202FPM", true) !== null);
  assert.equal(
    parseLibreTimestamp("19.12.2026 13:15:00", true),
    Date.UTC(2026, 11, 19, 13, 15, 0),
  );
  assert.equal(
    parseLibreTimestamp("19/12/2026 13:15:00", true),
    Date.UTC(2026, 11, 19, 13, 15, 0),
  );
  assert.equal(
    parseLibreTimestamp("2026-12-19 13:15:00", true),
    Date.UTC(2026, 11, 19, 13, 15, 0),
  );
  assert.equal(
    parseLibreTimestamp("2026-12-19T13:15:00Z", true),
    Date.UTC(2026, 11, 19, 13, 15, 0),
  );
  assert.equal(parseLibreTimestamp("   ", true), null);
});

test("inspectApiStatusEnvelope handles redirect, status 4 ToU, apiError, and array data", () => {
  assert.deepEqual(
    inspectApiStatusEnvelope({
      status: 0,
      data: { redirect: true, region: "de" },
    }),
    { kind: "redirect", region: "de" },
  );
  assert.deepEqual(
    inspectApiStatusEnvelope({
      status: 4,
      data: { step: { type: "tou", componentName: "AcceptDocument" } },
    }),
    { kind: "termsRequired", stepType: "tou" },
  );
  assert.deepEqual(
    inspectApiStatusEnvelope({
      status: 2,
      error: { message: "Bad request" },
    }),
    { kind: "apiError", status: 2, message: "Bad request" },
  );
  assert.deepEqual(
    inspectApiStatusEnvelope({
      status: 0,
      data: [{ patientId: "p1" }],
    }),
    { kind: "ok" },
  );
});

test("buildNoMeasurementDetail returns anonymized diagnostic summary", () => {
  const detail = buildNoMeasurementDetail("api-de.libreview.io", {
    status: 0,
    data: { connection: {}, graphData: [] },
  });
  assert.ok(detail.includes("host=api-de.libreview.io"));
  assert.ok(detail.includes("status=0"));
  assert.ok(detail.includes("conn=true"));
  assert.ok(detail.includes("gm=false"));
  assert.ok(detail.includes("graphData=0"));
});

test("trend arrows, delta calculation, and formatting follow Abbott definitions", () => {
  assert.equal(getTrendArrowSymbol(1), "↓");
  assert.equal(getTrendArrowSymbol(2), "↘");
  assert.equal(getTrendArrowSymbol(3), "→");
  assert.equal(getTrendArrowSymbol(4), "↗");
  assert.equal(getTrendArrowSymbol(5), "↑");
  assert.equal(getTrendArrowSymbol(undefined), "→");

  const base = makeReading({
    FactoryTimestamp: "12/19/2026 11:00:00 AM",
    Value: 100,
    ValueInMgPerDl: 100,
    TrendArrow: undefined,
  });
  const rising = makeReading({
    FactoryTimestamp: "12/19/2026 11:15:00 AM",
    Value: 120,
    ValueInMgPerDl: 120,
    TrendArrow: undefined,
  });
  const risingFast = makeReading({
    FactoryTimestamp: "12/19/2026 11:15:00 AM",
    Value: 135,
    ValueInMgPerDl: 135,
    TrendArrow: undefined,
  });
  const falling = makeReading({
    FactoryTimestamp: "12/19/2026 11:15:00 AM",
    Value: 82,
    ValueInMgPerDl: 82,
    TrendArrow: undefined,
  });
  const fallingFast = makeReading({
    FactoryTimestamp: "12/19/2026 11:15:00 AM",
    Value: 65,
    ValueInMgPerDl: 65,
    TrendArrow: undefined,
  });
  const stable = makeReading({
    FactoryTimestamp: "12/19/2026 11:15:00 AM",
    Value: 105,
    ValueInMgPerDl: 105,
    TrendArrow: undefined,
  });

  assert.equal(calculateTrendArrowFromHistory(rising, [base]), 4);
  assert.equal(calculateTrendArrowFromHistory(risingFast, [base]), 5);
  assert.equal(calculateTrendArrowFromHistory(stable, [base]), 3);
  assert.equal(calculateTrendArrowFromHistory(falling, [base]), 2);
  assert.equal(calculateTrendArrowFromHistory(fallingFast, [base]), 1);
  assert.equal(resolveTrendArrow(rising, [base]), 4);
  assert.equal(resolveTrendArrow({ ...rising, TrendArrow: 5 }, [base]), 5);

  assert.equal(calculateDelta(rising, [base]), 20);
  assert.equal(formatDelta(20), "+20");
  assert.equal(formatDelta(-3), "-3");
  assert.equal(formatDelta(0), "0");
  assert.equal(formatDelta(null), "--");
  assert.equal(getLatestReading([base, rising]).Value, 120);
});
