import { test } from "node:test";
import assert from "node:assert/strict";

import { callbackNumberOf, callcenterTabParams, canCallBack, describeWindow, filterLiveCalls, formatMinSec, isLiveRowStale, pbxParam, quickRange } from "./callcenter-dashboard.ts";

test("callcenterTabParams: answered/missed/all map straight through", () => {
  assert.deepEqual(callcenterTabParams("answered"), { tab: "answered" });
  assert.deepEqual(callcenterTabParams("missed"), { tab: "missed" });
  assert.deepEqual(callcenterTabParams("all"), { tab: "all" });
});

test("callcenterTabParams: FB and TV are a channel filter over 'all', not their own tab", () => {
  assert.deepEqual(callcenterTabParams("facebook"), { tab: "all", channel: "facebook" });
  assert.deepEqual(callcenterTabParams("tv"), { tab: "all", channel: "tv" });
});

test("quickRange: today is a single-day range", () => {
  assert.deepEqual(quickRange("today", new Date("2026-11-26T15:00:00")), { from: "2026-11-26", to: "2026-11-26" });
});

// "week" (Monday-through-today) was retired for the owner's 5 named presets (cmr-be #891,
// handoff-callcenter-rango-de-fechas-y-metricas.md §1) — replaced below, not dropped.
test("quickRange: yesterday is a single-day range, the day before now", () => {
  assert.deepEqual(quickRange("yesterday", new Date("2026-11-26T15:00:00")), { from: "2026-11-25", to: "2026-11-25" });
});

test("quickRange: last7 is 7 days inclusive, ending today", () => {
  assert.deepEqual(quickRange("last7", new Date("2026-11-26T15:00:00")), { from: "2026-11-20", to: "2026-11-26" });
});

test("quickRange: thisMonth starts on the 1st, ends today", () => {
  assert.deepEqual(quickRange("thisMonth", new Date("2026-11-26T15:00:00")), { from: "2026-11-01", to: "2026-11-26" });
});

test("quickRange: lastMonth is the full prior calendar month", () => {
  assert.deepEqual(quickRange("lastMonth", new Date("2026-11-05T15:00:00")), { from: "2026-10-01", to: "2026-10-31" });
});

test("quickRange: lastMonth across a year boundary", () => {
  assert.deepEqual(quickRange("lastMonth", new Date("2026-01-15T15:00:00")), { from: "2025-12-01", to: "2025-12-31" });
});

test("describeWindow: defaultedToToday reads as 'today', whatever days says", () => {
  assert.deepEqual(describeWindow({ defaultedToToday: true, days: 1 }), { kind: "today" });
});

test("describeWindow: an explicit window reads as a range with its day count", () => {
  assert.deepEqual(describeWindow({ defaultedToToday: false, days: 42 }), { kind: "range", days: 42 });
});

test("formatMinSec: formats seconds as m:ss with a zero-padded remainder", () => {
  assert.equal(formatMinSec(96), "1:36");
  assert.equal(formatMinSec(5), "0:05");
  assert.equal(formatMinSec(600), "10:00");
});

test("formatMinSec: never negative or NaN", () => {
  assert.equal(formatMinSec(-5), "0:00");
  assert.equal(formatMinSec(NaN), "0:00");
});

test("isLiveRowStale: a recent heartbeat is fresh", () => {
  const now = new Date("2026-11-26T15:00:00Z");
  const agentReportedAt = new Date("2026-11-26T14:58:00Z").toISOString();
  assert.equal(isLiveRowStale(agentReportedAt, now), false);
});

test("isLiveRowStale: an hour-old heartbeat is stale, never shown as live", () => {
  const now = new Date("2026-11-26T15:00:00Z");
  const agentReportedAt = new Date("2026-11-26T14:00:00Z").toISOString();
  assert.equal(isLiveRowStale(agentReportedAt, now), true);
});

test("isLiveRowStale: an unparseable timestamp is treated as stale, never as live", () => {
  assert.equal(isLiveRowStale("not-a-date", new Date()), true);
});

test("pbxParam: 'all' omits the param (today's combined behaviour); the others pass through", () => {
  assert.equal(pbxParam("all"), undefined);
  assert.equal(pbxParam("ucm-bayamon"), "ucm-bayamon");
  assert.equal(pbxParam("3cx"), "3cx");
});

test("callbackNumberOf: entrante/facebook/marypili carry the patient's own number in `from`", () => {
  const c = { from: "7871234567", toNumber: "2257", status: "contestada" };
  assert.equal(callbackNumberOf({ ...c, address: "entrante" }), "7871234567");
  assert.equal(callbackNumberOf({ ...c, address: "facebook" }), "7871234567");
  assert.equal(callbackNumberOf({ ...c, address: "marypili" }), "7871234567");
});

test("callbackNumberOf: a saliente call's outside party is `toNumber`, not `from` (the BE's own split, confirmed by the BE peer)", () => {
  // Real prod case this guards: an outbound call's `from` was "2257" (the operator's own extension).
  assert.equal(callbackNumberOf({ from: "2257", toNumber: "7871234567", address: "saliente", status: "contestada" }), "7871234567");
});

test("callbackNumberOf: no outside number at all (e.g. interna) is null", () => {
  assert.equal(callbackNumberOf({ from: "2222", toNumber: "2223", address: "interna", status: "contestada" }), null);
});

test("canCallBack: entrante/facebook/marypili carry the patient's own number in `from`", () => {
  const c = { from: "7871234567", toNumber: null, status: "contestada" };
  assert.equal(canCallBack({ ...c, address: "entrante" }), true);
  assert.equal(canCallBack({ ...c, address: "facebook" }), true);
  assert.equal(canCallBack({ ...c, address: "marypili" }), true);
});

test("canCallBack: an internal call is never callable back, even with a from", () => {
  assert.equal(canCallBack({ from: "2222", toNumber: "2223", address: "interna", status: "contestada" }), false);
});

test("canCallBack: a COMPLETED saliente call needs no callback — we already talked to them", () => {
  assert.equal(canCallBack({ from: "2257", toNumber: "7871234567", address: "saliente", status: "contestada" }), false);
});

test("canCallBack: a MISSED saliente call (they didn't pick up) IS callable back — the BE dials toNumber", () => {
  assert.equal(canCallBack({ from: "2257", toNumber: "7871234567", address: "saliente", status: "perdida" }), true);
  assert.equal(canCallBack({ from: "2257", toNumber: "7871234567", address: "saliente", status: "fallida" }), true);
});

test("canCallBack: no number at all (blank or missing) is never callable back", () => {
  assert.equal(canCallBack({ from: null, toNumber: null, address: "entrante", status: "contestada" }), false);
  assert.equal(canCallBack({ from: "  ", toNumber: null, address: "entrante", status: "contestada" }), false);
});

test("filterLiveCalls: 'all' returns every row, including the old per-extension feed's", () => {
  const rows = [{ direction: "entrante" }, { direction: null }, { direction: "saliente" }];
  assert.deepEqual(filterLiveCalls(rows, "all"), rows);
});

test("filterLiveCalls: a direction filter keeps only its own rows", () => {
  const rows = [{ direction: "entrante" }, { direction: "saliente" }, { direction: "entrante" }];
  assert.deepEqual(filterLiveCalls(rows, "entrante"), [{ direction: "entrante" }, { direction: "entrante" }]);
});

test("filterLiveCalls: an old per-extension row (no direction) never matches a specific filter", () => {
  const rows = [{ direction: null }, { direction: "interna" }];
  assert.deepEqual(filterLiveCalls(rows, "interna"), [{ direction: "interna" }]);
});
