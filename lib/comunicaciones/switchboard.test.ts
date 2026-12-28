import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isSwitchboardStateStale,
  switchboardAgentDot,
  switchboardChangeInFlight,
  switchboardChangeTargetsLine,
  switchboardChangeTargetsRingGroup,
  switchboardLineLabelKey,
  switchboardLineUnavailable,
  switchboardMinutesSince,
  switchboardHolidayDate,
  switchboardMonthDate,
  switchboardPendingChange,
  switchboardRingGroupSeconds,
  switchboardUndoableChanges,
  switchboardWeekdayDate,
} from "./switchboard.ts";

const NOW = new Date("2026-12-28T12:00:00Z");

test("switchboardMinutesSince: a timestamp 5 minutes back reads as 5", () => {
  assert.equal(switchboardMinutesSince("2026-12-28T11:55:00Z", NOW), 5);
});

test("isSwitchboardStateStale: null reportedAt is stale", () => {
  assert.equal(isSwitchboardStateStale(null, NOW), true);
});

test("isSwitchboardStateStale: within 3 minutes is fresh", () => {
  assert.equal(isSwitchboardStateStale("2026-12-28T11:58:00Z", NOW), false);
});

test("isSwitchboardStateStale: past 3 minutes is stale", () => {
  assert.equal(isSwitchboardStateStale("2026-12-28T11:56:00Z", NOW), true);
});

test("switchboardAgentDot: fresh report is green", () => {
  assert.equal(switchboardAgentDot("2026-12-28T11:59:00Z", NOW), "green");
});

test("switchboardAgentDot: behind but plausibly alive is amber", () => {
  assert.equal(switchboardAgentDot("2026-12-28T11:50:00Z", NOW), "amber");
});

test("switchboardAgentDot: long dead or never reported is red", () => {
  assert.equal(switchboardAgentDot("2026-12-28T11:00:00Z", NOW), "red");
  assert.equal(switchboardAgentDot(null, NOW), "red");
});

test("switchboardLineLabelKey: resolves by number, null when not catalogued", () => {
  const channels = [
    { number: "7875252100", labelKey: "callcenter.channel.promoFutura" },
    { number: "7873060040", labelKey: null },
  ];
  assert.equal(switchboardLineLabelKey("7875252100", channels), "callcenter.channel.promoFutura");
  assert.equal(switchboardLineLabelKey("7873060040", channels), null);
  assert.equal(switchboardLineLabelKey("0000000000", channels), null);
});

test("switchboardChangeInFlight: pending/taken are in flight, done/failed are not", () => {
  assert.equal(switchboardChangeInFlight({ status: "pending" }), true);
  assert.equal(switchboardChangeInFlight({ status: "taken" }), true);
  assert.equal(switchboardChangeInFlight({ status: "done" }), false);
  assert.equal(switchboardChangeInFlight({ status: "failed" }), false);
});

test("switchboardChangeTargetsLine: matches line_forward/line_ring_group by lineId only", () => {
  assert.equal(switchboardChangeTargetsLine({ kind: "line_forward", params: { lineId: "L1", enabled: false } }, "L1"), true);
  assert.equal(switchboardChangeTargetsLine({ kind: "line_ring_group", params: { lineId: "L1", ringGroup: "6404" } }, "L1"), true);
  assert.equal(switchboardChangeTargetsLine({ kind: "line_forward", params: { lineId: "L2" } }, "L1"), false);
  assert.equal(switchboardChangeTargetsLine({ kind: "ring_group_seconds", params: { ringGroup: "6404" } }, "L1"), false);
});

test("switchboardChangeTargetsRingGroup: matches ring_group_seconds by ringGroup only", () => {
  assert.equal(switchboardChangeTargetsRingGroup({ kind: "ring_group_seconds", params: { ringGroup: "6404" } }, "6404"), true);
  assert.equal(switchboardChangeTargetsRingGroup({ kind: "ring_group_seconds", params: { ringGroup: "6400" } }, "6404"), false);
  assert.equal(switchboardChangeTargetsRingGroup({ kind: "line_forward", params: { lineId: "L1" } }, "6404"), false);
});

test("switchboardPendingChange: finds the first in-flight change matching the predicate", () => {
  const changes = [
    { kind: "line_forward" as const, params: { lineId: "L1" }, status: "done" as const },
    { kind: "line_forward" as const, params: { lineId: "L1" }, status: "pending" as const },
    { kind: "line_forward" as const, params: { lineId: "L2" }, status: "pending" as const },
  ];
  const found = switchboardPendingChange(changes, (c) => switchboardChangeTargetsLine(c, "L1"));
  assert.equal(found?.status, "pending");
});

test("switchboardPendingChange: null when nothing matching is in flight", () => {
  const changes = [{ kind: "line_forward" as const, params: { lineId: "L1" }, status: "done" as const }];
  assert.equal(switchboardPendingChange(changes, (c) => switchboardChangeTargetsLine(c, "L1")), null);
});

test("switchboardUndoableChanges: a done change not yet undone is undoable", () => {
  const changes = [
    { id: "c1", status: "done" as const, undoOf: null },
    { id: "c2", status: "pending" as const, undoOf: null },
    { id: "c3", status: "done" as const, undoOf: "c1" },
  ];
  const undoable = switchboardUndoableChanges(changes);
  assert.equal(undoable.has("c1"), false);
  assert.equal(undoable.has("c2"), false);
  assert.equal(undoable.has("c3"), true);
});

test("switchboardWeekdayDate: mon lands on 2024-01-01 (a Monday), sun on 2024-01-07", () => {
  assert.equal(switchboardWeekdayDate("mon").toISOString().slice(0, 10), "2024-01-01");
  assert.equal(switchboardWeekdayDate("sun").toISOString().slice(0, 10), "2024-01-07");
});

test("switchboardMonthDate: month 1 is January, month 12 is December", () => {
  assert.equal(switchboardMonthDate(1).getUTCMonth(), 0);
  assert.equal(switchboardMonthDate(12).getUTCMonth(), 11);
});

test("switchboardHolidayDate: an explicit year is used, an omitted one falls back to a stand-in", () => {
  const withYear = switchboardHolidayDate({ month: 7, day: 4, year: 2027 });
  assert.equal(withYear.getUTCFullYear(), 2027);
  assert.equal(withYear.getUTCMonth(), 6);
  assert.equal(withYear.getUTCDate(), 4);
  const everyYear = switchboardHolidayDate({ month: 12, day: 25 });
  assert.equal(everyYear.getUTCMonth(), 11);
  assert.equal(everyYear.getUTCDate(), 25);
});

// 28-dic-2026 crash fix: a line/ring-group PBX report can arrive error-only, with no forward/seconds.
test("switchboardLineUnavailable: no report at all is unavailable", () => {
  assert.equal(switchboardLineUnavailable(null), true);
});

test("switchboardLineUnavailable: an error-only report (no forward) is unavailable", () => {
  assert.equal(switchboardLineUnavailable({ forward: undefined }), true);
});

test("switchboardLineUnavailable: a report with forward is available", () => {
  assert.equal(switchboardLineUnavailable({ forward: { enabled: true, destination: "x", timetype: "y" } }), false);
});

test("switchboardRingGroupSeconds: no report at all has no seconds", () => {
  assert.equal(switchboardRingGroupSeconds(null), null);
});

test("switchboardRingGroupSeconds: an error-only report (no seconds) has no seconds", () => {
  assert.equal(switchboardRingGroupSeconds({ seconds: undefined }), null);
});

test("switchboardRingGroupSeconds: a report with seconds returns the number", () => {
  assert.equal(switchboardRingGroupSeconds({ seconds: 30 }), 30);
});
