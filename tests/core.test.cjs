const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const resolveCompiled = (rel) => {
  const candidates = [
    path.join(__dirname, "..", ".test-dist", rel),
    path.join(__dirname, "..", ".test-dist", "src", rel),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return require(candidate);
    }
  }
  throw new Error(`Could not locate compiled module ${rel}`);
};

const {
  isValidRegion,
  buildApiBaseUrl,
  isAllowedApiBaseUrl,
  isValidApiVersion,
  inspectApiStatusEnvelope,
} = resolveCompiled("extension/utils/libreApiResilience.js");
const { getMgDl } = resolveCompiled("extension/utils/glucoseValue.js");
const { calculateDelta } = resolveCompiled("extension/utils/trendUtils.js");
const { calculateTimeAwareProjection } = resolveCompiled(
  "extension/popup/utils/glucoseUtils.js",
);
const { calculateXAxisConfig, calculateYAxisConfig } = resolveCompiled(
  "extension/popup/utils/chartAxis.js",
);
const {
  getDataDomain,
  INITIAL_ZOOM,
  resolveWindow,
  zoomBy,
  panBy,
  isFullyZoomedIn,
  isFullyZoomedOut,
} = resolveCompiled("extension/popup/utils/chartZoom.js");
const {
  getRatePerMinute,
  formatRate,
  interpolateValue,
  nearestReading,
  placeLine,
  fitLine,
  dragLine,
  getOrderedEndpoints,
  computeCalloutPosition,
} = resolveCompiled("extension/popup/utils/slopeLine.js");
const { formatDuration } = resolveCompiled("extension/utils/formatTime.js");
const { linearRegression } = resolveCompiled(
  "extension/popup/utils/linearRegression.js",
);
const { mergeMeasurement } = resolveCompiled(
  "extension/background/mergeMeasurement.js",
);
const { isMessage } = resolveCompiled("extension/messages.js");
const { toErrorMessage } = resolveCompiled("extension/utils/errors.js");

const makeReading = (iso, value, overrides = {}) => ({
  FactoryTimestamp: iso,
  Timestamp: iso,
  type: 1,
  ValueInMgPerDl: value,
  MeasurementColor: 1,
  GlucoseUnits: 1,
  Value: value,
  isHigh: false,
  isLow: false,
  ...overrides,
});

test("isValidRegion accepts region codes and rejects host injection", () => {
  for (const region of ["de", "eu", "eu2", "us", "ap", "ae", "jp", "la"]) {
    assert.equal(isValidRegion(region), true, region);
  }
  for (const region of [
    "x.evil.com/#",
    "de.",
    "",
    "a",
    "toolong1",
    "de/x",
    "de@",
  ]) {
    assert.equal(isValidRegion(region), false, region);
  }
});

test("buildApiBaseUrl builds region URLs and throws for invalid regions", () => {
  assert.equal(buildApiBaseUrl(), "https://api.libreview.io");
  assert.equal(buildApiBaseUrl("EU2"), "https://api-eu2.libreview.io");
  assert.throws(() => buildApiBaseUrl("x.evil.com/#"), /invalid region/);
});

test("inspectApiStatusEnvelope flags invalid redirect regions", () => {
  assert.deepEqual(
    inspectApiStatusEnvelope({
      status: 0,
      data: { redirect: true, region: "evil.com/#" },
    }),
    { kind: "invalidRedirect" },
  );
});

test("isAllowedApiBaseUrl only accepts libreview API hosts over https", () => {
  assert.equal(isAllowedApiBaseUrl("https://api.libreview.io"), true);
  assert.equal(isAllowedApiBaseUrl("https://api-de.libreview.io"), true);
  assert.equal(isAllowedApiBaseUrl("https://api-de.libreview.io/"), true);
  for (const url of [
    "http://api-de.libreview.io",
    "https://api-de.libreview.io.evil.com",
    "https://evil.com/api.libreview.io",
    "https://user:pw@api.libreview.io",
    "https://api.libreview.io:8443",
    "https://api.libreview.io/x",
    "not a url",
  ]) {
    assert.equal(isAllowedApiBaseUrl(url), false, url);
  }
});

test("isValidApiVersion accepts semver only", () => {
  assert.equal(isValidApiVersion("4.16.0"), true);
  assert.equal(isValidApiVersion("4.16"), false);
  assert.equal(isValidApiVersion("4.16.0\r\nx: y"), false);
});

test("getMgDl prefers ValueInMgPerDl and converts mmol/L", () => {
  assert.equal(
    getMgDl(
      makeReading("2026-12-19T10:00:00Z", 6.7, {
        ValueInMgPerDl: 121,
        GlucoseUnits: 0,
      }),
    ),
    121,
  );
  assert.equal(
    getMgDl(
      makeReading("2026-12-19T10:00:00Z", 10, {
        ValueInMgPerDl: undefined,
        GlucoseUnits: 0,
      }),
    ),
    180,
  );
  assert.equal(getMgDl(makeReading("2026-12-19T10:00:00Z", 140)), 140);
});

test("calculateDelta uses mg/dL for mmol/L accounts", () => {
  const prev = makeReading("2026-12-19T10:00:00Z", 6.0, {
    ValueInMgPerDl: 108,
    GlucoseUnits: 0,
  });
  const cur = makeReading("2026-12-19T10:05:00Z", 6.5, {
    ValueInMgPerDl: 117,
    GlucoseUnits: 0,
  });
  assert.equal(calculateDelta(cur, [prev, cur]), 9);
});

test("calculateTimeAwareProjection returns finite values for duplicate timestamps", () => {
  const iso = "2026-12-19T10:00:00Z";
  const data = [
    makeReading(iso, 100),
    makeReading(iso, 110),
    makeReading(iso, 120),
  ];
  const projection = calculateTimeAwareProjection(data);
  assert.ok(projection.length > 0);
  for (const point of projection) {
    assert.ok(Number.isFinite(point.value));
  }
});

test("calculateTimeAwareProjection clamps to 40–400 mg/dL", () => {
  const data = [
    makeReading("2026-12-19T10:00:00Z", 100),
    makeReading("2026-12-19T10:05:00Z", 70),
    makeReading("2026-12-19T10:10:00Z", 45),
  ];
  const projection = calculateTimeAwareProjection(data);
  assert.equal(projection[projection.length - 1].value, 40);
});

test("linearRegression fits exact lines and handles degenerate input", () => {
  assert.equal(linearRegression([]), null);
  assert.deepEqual(
    linearRegression([
      { x: 0, y: 100 },
      { x: 10, y: 120 },
      { x: 20, y: 140 },
    ]),
    { slope: 2, intercept: 100 },
  );
  assert.deepEqual(
    linearRegression([
      { x: 5, y: 90 },
      { x: 5, y: 110 },
    ]),
    { slope: 0, intercept: 100 },
  );
});

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 19, 10, 0, 0);

test("getDataDomain extends 60 minutes past the last reading", () => {
  assert.equal(getDataDomain([]), null);
  assert.deepEqual(getDataDomain([T0, T0 + HOUR]), {
    start: T0,
    end: T0 + 2 * HOUR,
  });
});

test("calculateXAxisConfig places aligned ticks inside the range", () => {
  const config = calculateXAxisConfig({ start: T0, end: T0 + 3 * HOUR });
  assert.deepEqual(config.domain, [T0, T0 + 3 * HOUR]);
  assert.deepEqual(config.ticks, [T0 + HOUR, T0 + 2 * HOUR, T0 + 3 * HOUR]);
  const zoomed = calculateXAxisConfig({ start: T0, end: T0 + 30 * MIN });
  assert.deepEqual(zoomed.ticks, [T0 + 10 * MIN, T0 + 20 * MIN, T0 + 30 * MIN]);
});

test("zoom starts on full history and follows the newest data", () => {
  const domain = { start: T0, end: T0 + 10 * HOUR };
  assert.deepEqual(resolveWindow(INITIAL_ZOOM, domain), domain);
  assert.equal(isFullyZoomedOut(INITIAL_ZOOM, domain), true);
  const zoomedIn = zoomBy(INITIAL_ZOOM, domain, 2);
  assert.deepEqual(zoomedIn, { start: null, duration: 5 * HOUR });
  assert.deepEqual(resolveWindow(zoomedIn, domain), {
    start: T0 + 5 * HOUR,
    end: T0 + 10 * HOUR,
  });
});

test("zoomBy keeps the anchor in place and clamps to limits", () => {
  const domain = { start: T0, end: T0 + 10 * HOUR };
  const anchored = zoomBy(INITIAL_ZOOM, domain, 2, T0 + 2 * HOUR);
  assert.deepEqual(anchored, { start: T0 + HOUR, duration: 5 * HOUR });
  const tiny = zoomBy(anchored, domain, 1000);
  assert.equal(tiny.duration, 30 * MIN);
  assert.equal(isFullyZoomedIn(tiny, domain), true);
  assert.deepEqual(zoomBy(tiny, domain, 0.0001), INITIAL_ZOOM);
  assert.equal(zoomBy(anchored, domain, Number.NaN), anchored);
});

test("panBy clamps to the domain and resumes following at the end", () => {
  const domain = { start: T0, end: T0 + 10 * HOUR };
  const window = { start: T0 + HOUR, duration: 2 * HOUR };
  assert.deepEqual(panBy(window, domain, -5 * HOUR), {
    start: T0,
    duration: 2 * HOUR,
  });
  assert.deepEqual(panBy(window, domain, 30 * MIN), {
    start: T0 + 90 * MIN,
    duration: 2 * HOUR,
  });
  assert.deepEqual(panBy(window, domain, 20 * HOUR), {
    start: null,
    duration: 2 * HOUR,
  });
});

const readingsAt = (...values) =>
  values.map((mgDl, i) => ({ time: T0 + i * 5 * MIN, mgDl }));

test("slope line rate and formatting", () => {
  const line = {
    start: { time: T0, mgDl: 100 },
    end: { time: T0 + 10 * MIN, mgDl: 124 },
  };
  assert.equal(getRatePerMinute(line), 2.4);
  assert.equal(formatRate(line, 1), "+2.4");
  assert.equal(formatRate(line, 10), "+24");
  const falling = { start: line.end, end: line.start };
  assert.equal(formatRate(falling, 1), "+2.4");
  const flat = {
    start: line.start,
    end: { time: T0 + 10 * MIN, mgDl: 100.01 },
  };
  assert.equal(formatRate(flat, 1), "±0.0");
  const tooShort = { start: line.start, end: { time: T0 + 30_000, mgDl: 1 } };
  assert.equal(getRatePerMinute(tooShort), null);
  assert.equal(formatRate(tooShort, 1), null);
});

test("interpolateValue and nearestReading", () => {
  const readings = readingsAt(100, 120, 110);
  assert.equal(interpolateValue(T0 + 2.5 * MIN, readings), 110);
  assert.equal(interpolateValue(T0 - HOUR, readings), 100);
  assert.equal(interpolateValue(T0 + HOUR, readings), 110);
  assert.equal(interpolateValue(T0, []), null);
  assert.deepEqual(nearestReading(T0 + 6 * MIN, readings), readings[1]);
  assert.equal(nearestReading(T0, []), null);
});

test("placeLine centers 30% of the window on the curve", () => {
  const readings = readingsAt(100, 110, 120, 130, 140);
  const line = placeLine({ start: T0, end: T0 + 20 * MIN }, readings);
  assert.deepEqual(line, {
    start: { time: T0 + 7 * MIN, mgDl: 114 },
    end: { time: T0 + 13 * MIN, mgDl: 126 },
  });
  assert.equal(placeLine({ start: T0, end: T0 }, readings), null);
});

test("fitLine fits a least-squares line between two times", () => {
  const readings = readingsAt(100, 112, 118, 130);
  const line = fitLine(T0 + 15 * MIN, T0, readings);
  assert.equal(line.start.time, T0);
  assert.equal(line.end.time, T0 + 15 * MIN);
  assert.ok(Math.abs(getRatePerMinute(line) - 1.92) < 1e-9);
  assert.equal(fitLine(T0, T0 + 30_000, readings), null);
  assert.equal(fitLine(T0 + MIN, T0 + 4 * MIN, readings), null);
});

test("dragLine moves one or both endpoints", () => {
  const line = {
    start: { time: T0, mgDl: 100 },
    end: { time: T0 + 10 * MIN, mgDl: 120 },
  };
  const delta = { time: 5 * MIN, mgDl: 10 };
  assert.deepEqual(dragLine(line, "start", delta).start, {
    time: T0 + 5 * MIN,
    mgDl: 110,
  });
  assert.deepEqual(dragLine(line, "end", delta).start, line.start);
  assert.deepEqual(dragLine(line, "move", delta), {
    start: { time: T0 + 5 * MIN, mgDl: 110 },
    end: { time: T0 + 15 * MIN, mgDl: 130 },
  });
  assert.equal(dragLine(line, "start", { time: 10 * MIN, mgDl: 0 }), null);
});

test("getOrderedEndpoints orders endpoints chronologically", () => {
  const normal = {
    start: { time: T0, mgDl: 100 },
    end: { time: T0 + 10 * MIN, mgDl: 150 },
  };
  assert.deepEqual(getOrderedEndpoints(normal), {
    earlier: normal.start,
    later: normal.end,
  });

  const reversed = { start: normal.end, end: normal.start };
  assert.deepEqual(getOrderedEndpoints(reversed), {
    earlier: normal.start,
    later: normal.end,
  });
});

test("computeCalloutPosition places above, clamps X, and flips below near top", () => {
  const bounds = { x: 50, y: 10, width: 300, height: 220 };
  const size = { width: 100, height: 24 };

  assert.deepEqual(computeCalloutPosition({ x: 200, y: 120 }, size, bounds), {
    x: 150,
    y: 80,
    side: "above",
  });

  assert.deepEqual(computeCalloutPosition({ x: 60, y: 120 }, size, bounds), {
    x: 54,
    y: 80,
    side: "above",
  });

  assert.deepEqual(computeCalloutPosition({ x: 340, y: 120 }, size, bounds), {
    x: 246,
    y: 80,
    side: "above",
  });

  assert.deepEqual(computeCalloutPosition({ x: 200, y: 20 }, size, bounds), {
    x: 150,
    y: 44,
    side: "below",
  });
});

test("formatDuration rounds to 5 minutes", () => {
  assert.equal(formatDuration(30 * MIN), "30m");
  assert.equal(formatDuration(3 * HOUR), "3h");
  assert.equal(formatDuration(3 * HOUR + 31 * MIN), "3h 30m");
});

test("calculateYAxisConfig pads and snaps to tick interval", () => {
  const config = calculateYAxisConfig([100, 150]);
  assert.equal(config.domain[0] % 25, 0);
  assert.equal(config.domain[1] % 25, 0);
  assert.ok(config.domain[0] <= 100 && config.domain[1] >= 150);
  assert.deepEqual(calculateYAxisConfig([]).domain, [0, 350]);
});

test("mergeMeasurement appends newer, replaces close, ignores older measurements", () => {
  const graph = [
    makeReading("2026-12-19T10:00:00Z", 100),
    makeReading("2026-12-19T10:05:00Z", 105),
  ];
  assert.equal(
    mergeMeasurement(graph, makeReading("2026-12-19T10:08:00Z", 110)).length,
    3,
  );
  const replaced = mergeMeasurement(
    graph,
    makeReading("2026-12-19T10:05:30Z", 107),
  );
  assert.equal(replaced.length, 2);
  assert.equal(replaced[1].Value, 107);
  const ignored = mergeMeasurement(
    graph,
    makeReading("2026-12-19T09:50:00Z", 90),
  );
  assert.equal(ignored[1].Value, 105);
  assert.equal(
    mergeMeasurement([], makeReading("2026-12-19T10:00:00Z", 99)).length,
    1,
  );
});

test("isMessage validates popup messages", () => {
  assert.equal(isMessage({ type: "GET_GLUCOSE_DATA" }), true);
  assert.equal(
    isMessage({
      type: "UPDATE_CREDENTIALS",
      credentials: { email: "a", password: "b" },
    }),
    true,
  );
  assert.equal(isMessage({ type: "UPDATE_CREDENTIALS" }), false);
  assert.equal(isMessage({ type: "NOPE" }), false);
  assert.equal(isMessage(null), false);
});

test("toErrorMessage handles unknown values", () => {
  assert.equal(toErrorMessage(new Error("x")), "x");
  assert.equal(toErrorMessage("y"), "y");
  assert.equal(toErrorMessage(42), "Unknown error");
});

test("ChromeStorage.setGlucoseData removes stale error keys", async () => {
  const local = { lastError: "old", lastErrorTime: 1 };
  global.chrome = {
    runtime: {},
    storage: {
      local: {
        get: async (keys) =>
          Object.fromEntries(
            keys.filter((k) => k in local).map((k) => [k, local[k]]),
          ),
        set: (data, cb) => {
          Object.assign(local, data);
          cb();
        },
        remove: (keys, cb) => {
          for (const k of keys) delete local[k];
          cb();
        },
      },
    },
  };
  const { ChromeStorage } = resolveCompiled("extension/utils/storage.js");
  await ChromeStorage.setGlucoseData(120, [
    makeReading("2026-12-19T10:00:00Z", 120),
  ]);
  assert.equal("lastError" in local, false);
  assert.equal("lastErrorTime" in local, false);
  assert.equal(local.lastGlucoseValue, 120);

  await ChromeStorage.clearHealthData();
  assert.equal("glucoseData" in local, false);
  assert.equal("lastGlucoseValue" in local, false);
  delete global.chrome;
});
