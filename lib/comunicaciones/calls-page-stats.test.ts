import { test } from "node:test";
import assert from "node:assert/strict";

import type { CallMeasures, CallsPageReports, CallsReport, MissedVerdictCatalogEntry } from "../api/calls-report.ts";
import { callsPageStats } from "./calls-page-stats.ts";

type Row = [
  group: Record<string, string | null>,
  calls: number,
  answered: number,
  avgTalkSeconds?: number,
  name?: string,
  recovered?: number,
  /** The four verdict measures (cmr-be PR #1014), unattended/quick_hangup/called_back/answered_later;
   *  defaults to all 0. */
  verdicts?: Partial<Pick<CallMeasures, "missedUnattended" | "missedQuickHangup" | "missedCalledBack" | "missedAnsweredLater">>,
];

/** The catalog's own order (unattended, quick_hangup, called_back, answered_later) — the BE's shape. */
export const VERDICT_CATALOG: MissedVerdictCatalogEntry[] = [
  { verdict: "unattended", measure: "missedUnattended", labelKey: "callcenter.missedVerdict.unattended" },
  { verdict: "quick_hangup", measure: "missedQuickHangup", labelKey: "callcenter.missedVerdict.quick_hangup" },
  { verdict: "called_back", measure: "missedCalledBack", labelKey: "callcenter.missedVerdict.called_back" },
  { verdict: "answered_later", measure: "missedAnsweredLater", labelKey: "callcenter.missedVerdict.answered_later" },
];
const ZERO_VERDICTS = VERDICT_CATALOG.map((c) => ({ verdict: c.verdict, calls: 0 }));

const report = (rows: Row[], extra: Partial<CallsReport<CallMeasures>> = {}): CallsReport<CallMeasures> => ({
  from: "2026-12-14",
  to: "2026-12-20",
  by: [],
  minCallsForRate: 10,
  rows: rows.map(([group, calls, answered, avgTalkSeconds = 0, name, recovered = 0, verdicts = {}]) => ({
    group,
    labels: { operator: name ?? null },
    calls,
    answered,
    missed: calls - answered,
    avgTalkSeconds,
    recovered,
    missedUnattended: verdicts.missedUnattended ?? 0,
    missedQuickHangup: verdicts.missedQuickHangup ?? 0,
    missedCalledBack: verdicts.missedCalledBack ?? 0,
    missedAnsweredLater: verdicts.missedAnsweredLater ?? 0,
    missedNotInbound: 0,
  })),
  // Deliberately wrong: the page never reads it, it mixes the three directions.
  total: {
    calls: 999,
    answered: 999,
    missed: 999,
    avgTalkSeconds: 999,
    recovered: 999,
    missedUnattended: 999,
    missedQuickHangup: 999,
    missedCalledBack: 999,
    missedAnsweredLater: 999,
    missedNotInbound: 999,
  },
  truncated: 0,
  missedVerdicts: VERDICT_CATALOG,
  ...extra,
});

const LINE = "7877052222";
const reports = (over: Partial<CallsPageReports> = {}): CallsPageReports => ({
  lines: report([
    [{ direction: "in", line: LINE, handledBy: "human" }, 8, 8, 60],
    [{ direction: "in", line: LINE, handledBy: "assistant_then_human" }, 2, 2, 160],
    [{ direction: "in", line: LINE, handledBy: "nobody" }, 5, 0],
    [{ direction: "in", line: "unknown", handledBy: "assistant" }, 1, 1, 30],
    [{ direction: "out", line: "unknown", handledBy: "human" }, 4, 3, 90],
    [{ direction: "internal", line: "internal", handledBy: "human" }, 7, 7, 10],
  ]),
  hours: report([
    [{ hour: "09", direction: "in", outcome: null }, 6, 4],
    [{ hour: "09", direction: "in", outcome: "booked" }, 2, 2],
    [{ hour: "09", direction: "out", outcome: "booked" }, 1, 1],
    [{ hour: "14", direction: "in", outcome: null }, 8, 5],
    [{ hour: "14", direction: "internal", outcome: null }, 7, 7],
  ]),
  people: report([
    [{ operator: null, direction: "in" }, 30, 1],
    [{ operator: "ana", direction: "in" }, 6, 5, 100, "Ana"],
    [{ operator: "zoe", direction: "in" }, 12, 10, 60, "Zoe"],
    [{ operator: "ana", direction: "out" }, 4, 3, 20, "Ana"],
  ]),
  ...over,
});
const lines = [{ number: LINE, labelKey: "callcenter.channel.general" }];

test("callsPageStats: customer calls are the inbound ones; outbound and internal stay apart", () => {
  const s = callsPageStats(reports(), lines, true);
  assert.deepEqual(s.inbound, {
    total: 16,
    answered: 11,
    missed: 5,
    answerRate: 68.8,
    avgTalkSeconds: 75,
    recovered: 0,
    unresolved: 5,
    resolvedRate: 68.8,
    verdicts: ZERO_VERDICTS,
  });
  assert.equal(s.outbound.total, 4);
  assert.equal(s.internal.total, 7);
});

test("callsPageStats: a rate needs the minimum of calls, and is never 0% for lack of them", () => {
  const s = callsPageStats(reports(), lines, true);
  assert.equal(s.outbound.answerRate, null);
  assert.equal(callsPageStats(reports({ lines: report([]) }), lines, true).inbound.answerRate, null);
  assert.equal(callsPageStats(reports({ lines: report([], { minCallsForRate: 0 }) }), lines, true).inbound.answerRate, null);
});

test("callsPageStats: one card per customer line, biggest first, the internal one apart", () => {
  const s = callsPageStats(reports(), lines, true);
  assert.deepEqual(s.lines.map((l) => [l.line, l.labelKey, l.total]), [[LINE, "callcenter.channel.general", 15], ["unknown", null, 1]]);
  assert.deepEqual(s.lines[0].handledBy, { human: 8, assistant_then_human: 2, nobody: 5, assistant: 0 });
  assert.equal(s.internalLine?.total, 7);
  assert.equal(callsPageStats(reports({ lines: report([]) }), lines, true).internalLine, null);
});

test("callsPageStats: the assistant's footprint counts the calls she passed on", () => {
  assert.equal(callsPageStats(reports(), lines, true).assistantHandled, 3);
});

test("callsPageStats: the 24 hours, inbound only, with zero where nothing rang", () => {
  const { byHour } = callsPageStats(reports(), lines, true);
  assert.equal(byHour.length, 24);
  assert.deepEqual(byHour[9], { hour: 9, total: 8, missed: 2 });
  assert.deepEqual(byHour[14], { hour: 14, total: 8, missed: 3 });
  assert.deepEqual(byHour[0], { hour: 0, total: 0, missed: 0 });
});

test("callsPageStats: the assistant's outcomes count every direction and skip calls without one", () => {
  assert.deepEqual(callsPageStats(reports(), lines, true).byOutcome, [{ outcome: "booked", total: 3 }]);
});

test("callsPageStats: a person's directions add up, the talk time weighed by answered calls", () => {
  const ana = callsPageStats(reports(), lines, true).people.find((p) => p.staffId === "ana");
  assert.deepEqual(ana, {
    staffId: "ana",
    staffName: "Ana",
    total: 10,
    answered: 8,
    missed: 2,
    answerRate: 80,
    avgTalkSeconds: 70,
    recovered: 0,
    unresolved: 2,
    resolvedRate: 80,
    verdicts: ZERO_VERDICTS,
  });
});

test("callsPageStats: people by calls only for who may rank them, else by name; no known person last", () => {
  const order = (canRank: boolean) => callsPageStats(reports(), lines, canRank).people.map((p) => p.staffName);
  assert.deepEqual(order(true), ["Zoe", "Ana", null]);
  assert.deepEqual(order(false), ["Ana", "Zoe", null]);
});

test("callsPageStats: missed calls by hour and by person are inbound only", () => {
  const { missed } = callsPageStats(reports(), lines, true);
  assert.equal(missed.total, 5);
  assert.deepEqual(missed.peakHour, { hour: 14, missed: 3 });
  assert.deepEqual(missed.people.map((p) => [p.staffName, p.missed]), [["Zoe", 2], ["Ana", 1], [null, 29]]);
  assert.deepEqual(missed.topPerson, { staffId: "zoe", staffName: "Zoe", missed: 2 });
});

test("callsPageStats: without the right to rank, nobody is singled out as the most missed", () => {
  const { missed } = callsPageStats(reports(), lines, false);
  assert.equal(missed.topPerson, null);
  assert.deepEqual(missed.people.map((p) => p.staffName), ["Ana", "Zoe", null]);
});

test("callsPageStats: nothing missed has no peak hour and no person", () => {
  const s = callsPageStats(reports({ hours: report([]), people: report([]), lines: report([]) }), lines, true);
  assert.deepEqual(s.missed, { total: 0, peakHour: null, topPerson: null, people: [] });
});

test("callsPageStats: recovered missed calls are summed, never averaged (cmr-be #998)", () => {
  const withRecovered = reports({
    lines: report([
      [{ direction: "in", line: LINE, handledBy: "human" }, 10, 6, 60, undefined, 2],
      [{ direction: "in", line: LINE, handledBy: "nobody" }, 6, 0, 0, undefined, 1],
    ]),
  });
  const s = callsPageStats(withRecovered, lines, true);
  assert.equal(s.inbound.total, 16);
  assert.equal(s.inbound.missed, 10);
  assert.equal(s.inbound.recovered, 3);
  assert.equal(s.inbound.unresolved, 7);
  // (6 answered + 3 recovered) / 16 = 56.3%
  assert.equal(s.inbound.resolvedRate, 56.3);
});

test("callsPageStats: resolvedRate needs the minimum of calls too, same rule as answerRate", () => {
  const few = reports({ lines: report([[{ direction: "in", line: LINE, handledBy: "nobody" }, 2, 0, 0, undefined, 1]]) });
  assert.equal(callsPageStats(few, lines, true).inbound.resolvedRate, null);
});

test("callsPageStats: the missed counter's segments are summed per the BE's own catalog, never hardcoded (cmr-be PR #1014)", () => {
  const withVerdicts = reports({
    lines: report([
      [{ direction: "in", line: LINE, handledBy: "nobody" }, 5, 0, 0, undefined, 0, { missedUnattended: 2, missedQuickHangup: 1 }],
      [{ direction: "in", line: LINE, handledBy: "human" }, 3, 3],
      [{ direction: "in", line: LINE, handledBy: "nobody" }, 4, 0, 0, undefined, 0, { missedUnattended: 1, missedCalledBack: 1, missedAnsweredLater: 2 }],
    ]),
  });
  const s = callsPageStats(withVerdicts, lines, true);
  assert.deepEqual(s.inbound.verdicts, [
    { verdict: "unattended", calls: 3 },
    { verdict: "quick_hangup", calls: 1 },
    { verdict: "called_back", calls: 1 },
    { verdict: "answered_later", calls: 2 },
  ]);
  // missed = 12 calls - 3 answered = 9: 2 of them (human-answered elsewhere) carry no verdict at all —
  // the verdict segments (3+1+1+2=7) need not add up to `missed` in this fixture, only the BE's own
  // guarantee (unattended+quick_hangup+called_back+answered_later = missed) applies to real rows.
  assert.equal(s.inbound.missed, 9);
});

test("callsPageStats: without a catalog from the BE, verdicts is an empty list, not a crash", () => {
  const noCatalog = reports({ lines: report([[{ direction: "in", line: LINE, handledBy: "nobody" }, 2, 0]], { missedVerdicts: undefined }) });
  assert.deepEqual(callsPageStats(noCatalog, lines, true).inbound.verdicts, []);
});

test("callsPageStats: rows the backend left out are said", () => {
  assert.equal(callsPageStats(reports(), lines, true).truncated, 0);
  assert.equal(callsPageStats(reports({ people: report([], { truncated: 3 }) }), lines, true).truncated, 3);
});
