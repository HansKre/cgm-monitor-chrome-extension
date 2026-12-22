// Generates a synthetic LibreLinkUp /graph payload (no real health data).
// Usage: node debug/generate-fixture.js > debug/fixtures/graph-data.sample.json
const READING_COUNT = 141;
const INTERVAL_MS = 5 * 60 * 1000;
const END_MS = Date.UTC(2026, 0, 15, 18, 0, 0);
const UTC_OFFSET_MS = 60 * 60 * 1000; // pretend local time is UTC+1

const toApiTimestamp = (ms) => {
  const date = new Date(ms);
  const hours = date.getUTCHours();
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()} ${hour12}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} ${hours < 12 ? "AM" : "PM"}`;
};

const syntheticValue = (index) =>
  Math.round(130 + 45 * Math.sin(index / 12) + 15 * Math.sin(index / 3.7));

const makeReading = (index, ms) => {
  const value = syntheticValue(index);
  return {
    FactoryTimestamp: toApiTimestamp(ms),
    Timestamp: toApiTimestamp(ms + UTC_OFFSET_MS),
    type: 0,
    ValueInMgPerDl: value,
    MeasurementColor: 1,
    GlucoseUnits: 1,
    Value: value,
    isHigh: false,
    isLow: false,
  };
};

const graphData = Array.from({ length: READING_COUNT }, (_, i) =>
  makeReading(i, END_MS - (READING_COUNT - 1 - i) * INTERVAL_MS),
);
const measurementMs = END_MS + 3 * 60 * 1000;
const measurement = {
  ...makeReading(READING_COUNT, measurementMs),
  type: 1,
  TrendArrow: 3,
  TrendMessage: null,
};

const payload = {
  status: 0,
  data: {
    connection: {
      id: "00000000-0000-0000-0000-000000000000",
      patientId: "00000000-0000-0000-0000-000000000001",
      firstName: "Sample",
      lastName: "Patient",
      targetLow: 70,
      targetHigh: 180,
      uom: 1,
      glucoseMeasurement: measurement,
      glucoseItem: measurement,
    },
    graphData,
  },
};

process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
