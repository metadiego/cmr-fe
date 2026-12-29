import { test } from "node:test";
import assert from "node:assert/strict";

import { resolveRange,
  callbackNumberOf,
  callcenterTabParams,
  canCallBack,
  canMarkNotInterested,
  channelLabelKey,
  channelLabelKeyMap,
  filterLiveCalls,
  formatCallTimestamp,
  formatHoursMinutes,
  formatLineNumber,
  formatMinSec,
  formatRatePercent,
  funnelRangeIncludesBacklogDay,
  funnelStepPercent,
  hangupBadgeVariant,
  isLiveRowStale,
  lineLabel,
  missedAssignedBadgeCount,
  pbxParam,
  quickRange,
  rangeDays,
  sortHangupFirst,
  supervisionSummaryValues,
  undoneEventIds,
} from "./callcenter-dashboard.ts";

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

test("supervisionSummaryValues: carries the KPI totals through with formatted rates", () => {
  const total = {
    assigned: 882,
    calledBack: 20,
    calledBackByAssignee: 5,
    calledBackByOther: 12,
    calledBackByUnknown: 3,
    answered: 18,
    registered: 4,
    booked: 3,
    attended: 1,
    untouched: 850,
    expired: 10,
    rates: { calledBack: 2.3, answered: 2.0, booked: 0.3 },
  };
  assert.deepEqual(supervisionSummaryValues(total), {
    assigned: 882,
    calledBack: 20,
    calledBackRate: "2.3%",
    calledBackByAssignee: 5,
    calledBackByOther: 12,
    calledBackByUnknown: 3,
    answered: 18,
    answeredRate: "2%",
    registered: 4,
    booked: 3,
    bookedRate: "0.3%",
    attended: 1,
    untouchedExpired: 860,
  });
});

test("supervisionSummaryValues: no denominator yet is a dash, not 0%, untouched+expired combined", () => {
  const total = {
    assigned: 10,
    calledBack: 0,
    calledBackByAssignee: 0,
    calledBackByOther: 0,
    calledBackByUnknown: 0,
    answered: 0,
    registered: 0,
    booked: 0,
    attended: 0,
    untouched: 0,
    expired: 0,
    rates: { calledBack: null, answered: null, booked: null },
  };
  const v = supervisionSummaryValues(total);
  assert.equal(v.calledBackRate, "—");
  assert.equal(v.untouchedExpired, 0);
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

test("rangeDays: both days count", () => {
  assert.equal(rangeDays("2026-12-26", "2026-12-26"), 1);
  assert.equal(rangeDays("2026-02-27", "2026-03-02"), 4);
});

test("rangeDays: a clock change inside the range does not lose a day", () => {
  assert.equal(rangeDays("2026-03-01", "2026-03-31"), 31);
});

test("formatCallTimestamp: es is weekday + dd-mm-yyyy + 12h am/pm glued, in the PR zone", () => {
  // 2026-12-13 20:32 AST (UTC-4) = Sunday.
  assert.equal(formatCallTimestamp("2026-12-14T00:32:00Z", "es"), "Dom 13-12-2026 8:32pm");
});

test("formatCallTimestamp: en is weekday + mm-dd-yyyy, same instant", () => {
  assert.equal(formatCallTimestamp("2026-12-14T00:32:00Z", "en"), "Sun 12-13-2026 8:32pm");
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

// cmr-be #897 §2 narrowed `direction` to entrante|saliente|interna: the switchboard no longer
// reports "facebook"/"marypili" as a direction (that identity lives in channel/line/journey now),
// so those calls simply read `direction: "entrante"`. This single "entrante" case below REPLACES
// the three old entrante/facebook/marypili assertions — same real-world behaviour (a Facebook-origin
// or Marypili-direct call still carries the patient's own number in `from`), one case instead of three.
test("callbackNumberOf: an inbound call (entrante — covers the old facebook/marypili pseudo-directions too) carries the patient's own number in `from`", () => {
  assert.equal(callbackNumberOf({ from: "7871234567", toNumber: "2257", direction: "entrante", status: "contestada" }), "7871234567");
});

test("callbackNumberOf: a saliente call's outside party is `toNumber`, not `from` (the BE's own split, confirmed by the BE peer)", () => {
  // Real prod case this guards: an outbound call's `from` was "2257" (the operator's own extension).
  assert.equal(callbackNumberOf({ from: "2257", toNumber: "7871234567", direction: "saliente", status: "contestada" }), "7871234567");
});

test("callbackNumberOf: no outside number at all (e.g. interna) is null", () => {
  assert.equal(callbackNumberOf({ from: "2222", toNumber: "2223", direction: "interna", status: "contestada" }), null);
});

// Same consolidation as callbackNumberOf above: one "entrante" case replaces the old three.
test("canCallBack: an inbound call (entrante — covers the old facebook/marypili pseudo-directions too) carries the patient's own number in `from`", () => {
  assert.equal(canCallBack({ from: "7871234567", toNumber: null, direction: "entrante", status: "contestada" }), true);
});

test("canCallBack: an internal call is never callable back, even with a from", () => {
  assert.equal(canCallBack({ from: "2222", toNumber: "2223", direction: "interna", status: "contestada" }), false);
});

test("canCallBack: a COMPLETED saliente call needs no callback — we already talked to them", () => {
  assert.equal(canCallBack({ from: "2257", toNumber: "7871234567", direction: "saliente", status: "contestada" }), false);
});

test("canCallBack: a MISSED saliente call (they didn't pick up) IS callable back — the BE dials toNumber", () => {
  assert.equal(canCallBack({ from: "2257", toNumber: "7871234567", direction: "saliente", status: "perdida" }), true);
  assert.equal(canCallBack({ from: "2257", toNumber: "7871234567", direction: "saliente", status: "fallida" }), true);
});

test("canCallBack: no number at all (blank or missing) is never callable back", () => {
  assert.equal(canCallBack({ from: null, toNumber: null, direction: "entrante", status: "contestada" }), false);
  assert.equal(canCallBack({ from: "  ", toNumber: null, direction: "entrante", status: "contestada" }), false);
});

test("lineLabel: a resolvable labelKey is translated", () => {
  const t = (k: string) => (k === "callcenter.channel.3cx" ? "3CX" : k);
  assert.equal(lineLabel({ line: "7877052222", labelKey: "callcenter.channel.3cx" }, () => true, t), "3CX");
});

test("lineLabel: an unmapped labelKey falls back to the formatted line number, never raw digits or the key itself", () => {
  assert.equal(lineLabel({ line: "7877807575", labelKey: "callcenter.channel.unmapped" }, () => false, () => ""), "787-780-7575");
});

test("lineLabel: no labelKey at all falls back the same way", () => {
  assert.equal(lineLabel({ line: "7877807575", labelKey: null }, () => false, () => ""), "787-780-7575");
});

test("lineLabel: the literal unknown/internal lines with no labelKey are translated, never shown as raw English", () => {
  const keys: Record<string, string> = { "callcenter.line.unknown": "Línea desconocida", "callcenter.line.internal": "Interna" };
  const has = (k: string) => k in keys;
  const t = (k: string) => keys[k] ?? k;
  assert.equal(lineLabel({ line: "unknown", labelKey: null }, has, t), "Línea desconocida");
  assert.equal(lineLabel({ line: "internal", labelKey: null }, has, t), "Interna");
});

test("lineLabel: a resolvable labelKey still wins over the unknown/internal fallback", () => {
  const t = (k: string) => (k === "callcenter.channel.x" ? "X" : k);
  assert.equal(lineLabel({ line: "unknown", labelKey: "callcenter.channel.x" }, () => true, t), "X");
});

test("lineLabel: a call with no line (outbound, internal) shows a muted dash, never an empty slot", () => {
  assert.equal(lineLabel({ line: null, labelKey: null }, () => false, () => ""), "—");
});

test("formatLineNumber: 10 digits group as 3-3-4", () => {
  assert.equal(formatLineNumber("7877052222"), "787-705-2222");
});

test("formatLineNumber: a non-10-digit line (e.g. 'unknown'/'internal') passes through unchanged", () => {
  assert.equal(formatLineNumber("unknown"), "unknown");
  assert.equal(formatLineNumber("internal"), "internal");
});

test("channelLabelKeyMap: keys by channel, skipping a null labelKey", () => {
  const map = channelLabelKeyMap([
    { channel: "tv", labelKey: "callcenter.channel.promoFutura" },
    { channel: "facebook", labelKey: null },
  ]);
  assert.equal(map.get("tv"), "callcenter.channel.promoFutura");
  assert.equal(map.has("facebook"), false);
});

test("channelLabelKey: prefers the catalogue's current labelKey over the historical interpolated guess — the exact bug a renamed line (787-710-2800, channel stays 'tv') hit", () => {
  const map = channelLabelKeyMap([{ channel: "tv", labelKey: "callcenter.channel.promoFutura" }]);
  assert.equal(channelLabelKey("tv", map), "callcenter.channel.promoFutura");
});

test("channelLabelKey: falls back to the interpolated key when the channel is unmapped, the map has no entry, or the catalogue hasn't loaded yet", () => {
  const map = channelLabelKeyMap([{ channel: "tv", labelKey: "callcenter.channel.promoFutura" }]);
  assert.equal(channelLabelKey("facebook", map), "callcenter.channel.facebook");
  assert.equal(channelLabelKey("tv", null), "callcenter.channel.tv");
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

test("missedAssignedBadgeCount: an operator with her own pending items sees those", () => {
  assert.equal(missedAssignedBadgeCount({ mine: 5, pending: 817 }), 5);
});

test("missedAssignedBadgeCount: a manager with no personal assignments (mine=0) sees the team total", () => {
  assert.equal(missedAssignedBadgeCount({ mine: 0, pending: 817 }), 817);
});

test("canMarkNotInterested: pending and the operator's own closed statuses, not contacted/booked/itself", () => {
  assert.equal(canMarkNotInterested("pending"), true);
  assert.equal(canMarkNotInterested("done"), true);
  assert.equal(canMarkNotInterested("called_back"), true);
  assert.equal(canMarkNotInterested("got_through"), true);
  assert.equal(canMarkNotInterested("contacted"), false);
  assert.equal(canMarkNotInterested("booked"), false);
  assert.equal(canMarkNotInterested("not_interested"), false);
});

test("formatHoursMinutes: under an hour is just minutes", () => {
  assert.equal(formatHoursMinutes(45), "45min");
});

test("formatHoursMinutes: an hour or more shows both", () => {
  assert.equal(formatHoursMinutes(135), "2h 15min");
});

test("formatHoursMinutes: null (nothing measured yet) is a muted dash, never a guessed duration", () => {
  assert.equal(formatHoursMinutes(null), "—");
});

test("formatHoursMinutes: never negative or NaN", () => {
  assert.equal(formatHoursMinutes(-5), "0min");
  assert.equal(formatHoursMinutes(NaN), "—");
});

test("funnelStepPercent: a step's percentage of the FIRST step, not the step before it", () => {
  assert.equal(funnelStepPercent(50, 200), 25);
});

test("formatRatePercent: a number appends %, as the BE already rounded it", () => {
  assert.equal(formatRatePercent(42.3), "42.3%");
});

test("formatRatePercent: null (no denominator) is a muted dash, never 0%", () => {
  assert.equal(formatRatePercent(null), "—");
});

test("funnelStepPercent: zero assigned never divides by zero", () => {
  assert.equal(funnelStepPercent(0, 0), null);
});

test("undoneEventIds: an undone event strikes through the earlier event it points at via sourceRef", () => {
  const events = [
    { id: "1", sourceRef: "ref-1", undoesSourceRef: null },
    { id: "2", sourceRef: "ref-2", undoesSourceRef: "ref-1" },
  ];
  assert.deepEqual(undoneEventIds(events), new Set(["1"]));
});

test("undoneEventIds: no undone events means nothing struck through", () => {
  const events = [{ id: "1", sourceRef: "ref-1", undoesSourceRef: null }];
  assert.deepEqual(undoneEventIds(events), new Set());
});

test("funnelRangeIncludesBacklogDay: a range spanning 14-dic is flagged", () => {
  assert.equal(funnelRangeIncludesBacklogDay("2026-12-13", "2026-12-15"), true);
});

test("funnelRangeIncludesBacklogDay: a range before or after 14-dic is not flagged", () => {
  assert.equal(funnelRangeIncludesBacklogDay("2026-12-10", "2026-12-13"), false);
  assert.equal(funnelRangeIncludesBacklogDay("2026-12-15", "2026-12-20"), false);
});

test("hangupBadgeVariant: repeat is destructive, a single quick hangup is outline, anything else is no badge", () => {
  assert.equal(hangupBadgeVariant("repeat_quick_hangup"), "destructive");
  assert.equal(hangupBadgeVariant("quick_hangup"), "outline");
  assert.equal(hangupBadgeVariant(null), null);
  assert.equal(hangupBadgeVariant(undefined), null);
});

test("sortHangupFirst: repeat-hangup rows move to the top, order otherwise unchanged", () => {
  const items = [
    { id: "a", hangupPattern: null },
    { id: "b", hangupPattern: "repeat_quick_hangup" as const },
    { id: "c", hangupPattern: "quick_hangup" as const },
    { id: "d", hangupPattern: "repeat_quick_hangup" as const },
  ];
  assert.deepEqual(
    sortHangupFirst(items).map((i) => i.id),
    ["b", "d", "a", "c"],
  );
});

test("resolveRange: presets resolve against now, custom keeps the typed days", () => {
  const now = new Date(2026, 11, 17, 10, 0);
  assert.deepEqual(resolveRange("today", "2026-01-01", "2026-01-02", now), { from: "2026-12-17", to: "2026-12-17" });
  assert.deepEqual(resolveRange("last7", "", "", now), { from: "2026-12-11", to: "2026-12-17" });
  assert.deepEqual(resolveRange("custom", "2026-12-01", "2026-12-05", now), { from: "2026-12-01", to: "2026-12-05" });
});
