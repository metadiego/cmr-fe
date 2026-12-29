import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isSwitchboardStateStale,
  isThreeCxSwitchboard,
  switchboardAgentDot,
  switchboardChangeInFlight,
  switchboardChangeScalar,
  switchboardChangeTargetsLine,
  switchboardChangeTargetsRingGroup,
  switchboardForwardDestinationDetail,
  switchboardHolidayDateOrNull,
  switchboardHumanLabel,
  switchboardLineLabelKey,
  switchboardLineUnavailable,
  switchboardMinutesSince,
  switchboardHolidayDate,
  switchboardMonthDate,
  switchboardPatchSentUnverified,
  switchboardPendingChange,
  switchboardRingGroupSeconds,
  switchboardRingSecondsDetail,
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
    { id: "c1", status: "done" as const, undoOf: null, after: null },
    { id: "c2", status: "pending" as const, undoOf: null, after: null },
    { id: "c3", status: "done" as const, undoOf: "c1", after: null },
  ];
  const undoable = switchboardUndoableChanges(changes);
  assert.equal(undoable.has("c1"), false);
  assert.equal(undoable.has("c2"), false);
  assert.equal(undoable.has("c3"), true);
});

test("switchboardUndoableChanges: a failed 3CX change with patchSent is undoable too (cmr-be #1005)", () => {
  const changes = [
    { id: "c1", status: "failed" as const, undoOf: null, after: { patchSent: true } },
    { id: "c2", status: "failed" as const, undoOf: null, after: { patchSent: false } },
    { id: "c3", status: "failed" as const, undoOf: null, after: null },
  ];
  const undoable = switchboardUndoableChanges(changes);
  assert.equal(undoable.has("c1"), true);
  assert.equal(undoable.has("c2"), false);
  assert.equal(undoable.has("c3"), false);
});

test("switchboardPatchSentUnverified: only a failed change whose after.patchSent is true", () => {
  assert.equal(switchboardPatchSentUnverified({ status: "failed", after: { patchSent: true } }), true);
  assert.equal(switchboardPatchSentUnverified({ status: "failed", after: { patchSent: false } }), false);
  assert.equal(switchboardPatchSentUnverified({ status: "failed", after: null }), false);
  assert.equal(switchboardPatchSentUnverified({ status: "done", after: { patchSent: true } }), false);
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

// 28-dic-2026 design-pass fix: a recurring holiday reported from production without month/day used
// to render Intl's own "Invalid Date" text — this must return null instead, so the screen can show a
// muted "—" (never a guess).
test("switchboardHolidayDateOrNull: a normal holiday with year is valid", () => {
  const d = switchboardHolidayDateOrNull({ month: 7, day: 4, year: 2027 });
  assert.ok(d);
  assert.equal(d.getUTCFullYear(), 2027);
});

test("switchboardHolidayDateOrNull: a normal every-year holiday (no year) is valid", () => {
  const d = switchboardHolidayDateOrNull({ month: 1, day: 1 });
  assert.ok(d);
  assert.equal(d.getUTCMonth(), 0);
  assert.equal(d.getUTCDate(), 1);
});

test("switchboardHolidayDateOrNull: a missing month is null, not Invalid Date", () => {
  assert.equal(switchboardHolidayDateOrNull({ month: undefined, day: 1 }), null);
});

test("switchboardHolidayDateOrNull: a missing day is null, not Invalid Date", () => {
  assert.equal(switchboardHolidayDateOrNull({ month: 1, day: undefined }), null);
});

test("switchboardHolidayDateOrNull: a numeric-string month/day still resolves", () => {
  const d = switchboardHolidayDateOrNull({ month: "12", day: "25" });
  assert.ok(d);
  assert.equal(d.getUTCMonth(), 11);
  assert.equal(d.getUTCDate(), 25);
});

test("switchboardHumanLabel: plain text is unchanged", () => {
  assert.equal(switchboardHumanLabel("Facebook"), "Facebook");
});

test("switchboardHumanLabel: a single underscore becomes a space", () => {
  assert.equal(switchboardHumanLabel("Ano_Nuevo"), "Ano Nuevo");
});

test("switchboardHumanLabel: multiple underscores each become a space", () => {
  assert.equal(switchboardHumanLabel("Piloto_Maripili_6404"), "Piloto Maripili 6404");
});

test("switchboardHumanLabel: leading/trailing underscores are trimmed away", () => {
  assert.equal(switchboardHumanLabel("_Reyes_"), "Reyes");
});

test("switchboardChangeScalar: a string passes through", () => {
  assert.equal(switchboardChangeScalar("6404"), "6404");
});

test("switchboardChangeScalar: numbers and booleans stringify", () => {
  assert.equal(switchboardChangeScalar(30), "30");
  assert.equal(switchboardChangeScalar(true), "true");
});

test("switchboardChangeScalar: an object, array, null or undefined is never rendered", () => {
  assert.equal(switchboardChangeScalar({ a: 1 }), null);
  assert.equal(switchboardChangeScalar([1, 2]), null);
  assert.equal(switchboardChangeScalar(null), null);
  assert.equal(switchboardChangeScalar(undefined), null);
});

// cmr-be PR #1005 (handoff-switchboard-3cx.md): the 3CX driver applies a change synchronously, never
// `pending`.
test("isThreeCxSwitchboard: driver threecx is true, agent is false", () => {
  assert.equal(isThreeCxSwitchboard({ driver: "threecx" }), true);
  assert.equal(isThreeCxSwitchboard({ driver: "agent" }), false);
});

test("switchboardRingSecondsDetail: pulls ringSeconds out of a line_ring_seconds before/after", () => {
  const change = { kind: "line_ring_seconds" as const, before: { ringSeconds: 10 }, after: { ringSeconds: 20 } };
  assert.deepEqual(switchboardRingSecondsDetail(change), { before: 10, after: 20 });
});

test("switchboardRingSecondsDetail: null for any other kind", () => {
  const change = { kind: "line_forward" as const, before: { ringSeconds: 10 }, after: { ringSeconds: 20 } };
  assert.equal(switchboardRingSecondsDetail(change), null);
});

test("switchboardRingSecondsDetail: null when either side is missing the number", () => {
  const change = { kind: "line_ring_seconds" as const, before: {}, after: { ringSeconds: 20 } };
  assert.equal(switchboardRingSecondsDetail(change), null);
});

test("switchboardForwardDestinationDetail: pulls forward.destination out of a 3CX line_forward before/after", () => {
  const change = {
    kind: "line_forward" as const,
    before: { forward: { destination: "queue" } },
    after: { forward: { destination: "marypili" } },
  };
  assert.deepEqual(switchboardForwardDestinationDetail(change), { before: "queue", after: "marypili" });
});

test("switchboardForwardDestinationDetail: null for any other kind", () => {
  const change = { kind: "line_ring_seconds" as const, before: { forward: { destination: "queue" } }, after: {} };
  assert.equal(switchboardForwardDestinationDetail(change), null);
});

test("switchboardForwardDestinationDetail: null for an agent central's scalar before/after (no nested forward)", () => {
  const change = { kind: "line_forward" as const, before: true, after: false };
  assert.equal(switchboardForwardDestinationDetail(change), null);
});
