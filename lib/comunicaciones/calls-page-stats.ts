import type { CallHandledBy, CallOutcome } from "../api/callcenter.ts";
import type { CallMeasures, CallsPageReports, CallsReportRow, MissedVerdictCatalogEntry } from "../api/calls-report.ts";

// What the call-center page shows, added up from its three reads of the calls report
// (docs/specs/call-analytics-handoff-fe.md «Tres peticiones»). Pure.

export type CallCount = {
  total: number;
  answered: number;
  missed: number;
  /** Percent with one decimal; null under `minCallsForRate` calls: shown as «—», never 0% or 100%. */
  answerRate: number | null;
  avgTalkSeconds: number;
  /** Of `missed`, since resolved (cmr-be PR #998): the customer called back and was answered, we called
   *  them back and they answered, or a requested callback did not fail. */
  recovered: number;
  /** `missed - recovered` — the calls still genuinely unresolved. */
  unresolved: number;
  /** `(answered + recovered) / total` in %, null under `minCallsForRate`, same rule as `answerRate`. */
  resolvedRate: number | null;
  /** The missed counter's own segments (cmr-be PR #1014), in the catalog's order — never hardcoded
   *  here, see `missedVerdictSegments`. Empty when the BE hasn't sent the catalog yet. */
  verdicts: MissedVerdictSegment[];
};

export type MissedVerdictSegment = { verdict: string; calls: number };
export type CallLineCount = CallCount & { line: string; labelKey: string | null; handledBy: Record<CallHandledBy, number> };
/** `staffId` null = the calls of no known person, all in one row. */
export type CallPersonCount = CallCount & { staffId: string | null; staffName: string | null };
export type MissedPerson = { staffId: string | null; staffName: string | null; missed: number };

export type CallsPageStats = {
  minCallsForRate: number;
  /** Customer calls; outbound and internal are never added to them. */
  inbound: CallCount;
  outbound: CallCount;
  internal: CallCount;
  /** Customer calls the assistant took, alone or before passing them to a person. */
  assistantHandled: number;
  /** One per line customers called, biggest first. */
  lines: CallLineCount[];
  internalLine: CallLineCount | null;
  /** The 24 hours, customer calls. */
  byHour: { hour: number; total: number; missed: number }[];
  /** What the assistant ended her calls in, in every direction. */
  byOutcome: { outcome: CallOutcome; total: number }[];
  /** In every direction. A transferred call counts for each person who answered: never add these up. */
  people: CallPersonCount[];
  missed: {
    total: number;
    /** The earliest on a tie. */
    peakHour: { hour: number; missed: number } | null;
    /** Null for whoever may not rank people. */
    topPerson: MissedPerson | null;
    people: MissedPerson[];
  };
  /** Rows the backend left out: the numbers would be incomplete. */
  truncated: number;
};

type Row = CallsReportRow<CallMeasures>;

function groupBy(rows: readonly Row[], cut: string): Map<string | null, Row[]> {
  const out = new Map<string | null, Row[]>();
  for (const r of rows) {
    const key = r.group[cut] ?? null;
    out.set(key, [...(out.get(key) ?? []), r]);
  }
  return out;
}

/** Sums each catalog segment's own `CallMeasures` field across rows — never a hardcoded field list, so
 *  a verdict the BE adds later is summed here without a FE change. */
function missedVerdictSegments(rows: readonly Row[], catalog: readonly MissedVerdictCatalogEntry[]): MissedVerdictSegment[] {
  return catalog.map((entry) => ({
    verdict: entry.verdict,
    calls: rows.reduce((sum, r) => sum + (r[entry.measure] ?? 0), 0),
  }));
}

/** Rows that share no call, added up: rates are worked out again, never averaged. */
function addUp(rows: readonly Row[], minCallsForRate: number, verdictCatalog: readonly MissedVerdictCatalogEntry[]): CallCount {
  let total = 0;
  let answered = 0;
  let recovered = 0;
  let talk = 0;
  for (const r of rows) {
    total += r.calls;
    answered += r.answered;
    recovered += r.recovered;
    talk += r.avgTalkSeconds * r.answered;
  }
  const missed = total - answered;
  const enoughCalls = total > 0 && total >= minCallsForRate;
  return {
    total,
    answered,
    missed,
    answerRate: enoughCalls ? Math.round((answered / total) * 1000) / 10 : null,
    avgTalkSeconds: answered ? Math.round(talk / answered) : 0,
    recovered,
    unresolved: missed - recovered,
    resolvedRate: enoughCalls ? Math.round(((answered + recovered) / total) * 1000) / 10 : null,
    verdicts: missedVerdictSegments(rows, verdictCatalog),
  };
}

/** Most first only for whoever may rank people, else by name; the row of no known person always last. */
function orderPeople<P extends { staffId: string | null; staffName: string | null }>(
  people: P[],
  canRankPeople: boolean,
  measure: (p: P) => number,
): P[] {
  return people.sort(
    (a, b) =>
      Number(a.staffId === null) - Number(b.staffId === null) ||
      (canRankPeople ? measure(b) - measure(a) : 0) ||
      (a.staffName ?? "\uffff").localeCompare(b.staffName ?? "\uffff"),
  );
}

export function callsPageStats(
  { lines, hours, people }: CallsPageReports,
  /** Our lines, for the name of each one. */
  ourLines: readonly { number: string; labelKey: string | null }[],
  canRankPeople: boolean,
): CallsPageStats {
  const min = lines.minCallsForRate;
  const verdictCatalog = lines.missedVerdicts ?? [];
  const byDirection = groupBy(lines.rows, "direction");
  const inbound = byDirection.get("in") ?? [];
  const labelKeys = new Map(ourLines.map((l) => [l.number, l.labelKey]));

  const lineCounts = (rows: readonly Row[]): CallLineCount[] =>
    [...groupBy(rows, "line")]
      .map(([line, ofLine]) => {
        const handledBy: Record<CallHandledBy, number> = { assistant: 0, assistant_then_human: 0, human: 0, nobody: 0 };
        for (const r of ofLine) handledBy[r.group.handledBy as CallHandledBy] += r.calls;
        return { line: line ?? "unknown", labelKey: labelKeys.get(line ?? "") ?? null, handledBy, ...addUp(ofLine, min, verdictCatalog) };
      })
      .sort((a, b) => b.total - a.total);

  const customerLines = lineCounts(inbound);
  const inboundCount = addUp(inbound, min, verdictCatalog);

  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, total: 0, missed: 0 }));
  const outcomes = new Map<CallOutcome, number>();
  for (const r of hours.rows) {
    if (r.group.direction === "in" && r.group.hour !== null) {
      const h = byHour[Number(r.group.hour)];
      h.total += r.calls;
      h.missed += r.missed;
    }
    const outcome = r.group.outcome as CallOutcome | null;
    if (outcome) outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + r.calls);
  }
  const peakHour = byHour.reduce((best, h) => (h.missed > best.missed ? h : best));

  const ofPerson = [...groupBy(people.rows, "operator")].map(([staffId, rows]) => ({
    staffId,
    staffName: rows[0].labels.operator ?? null,
    rows,
  }));
  const missedPeople = orderPeople(
    ofPerson
      .map(({ staffId, staffName, rows }) => ({
        staffId,
        staffName,
        missed: rows.filter((r) => r.group.direction === "in").reduce((sum, r) => sum + r.missed, 0),
      }))
      .filter((p) => p.missed > 0),
    canRankPeople,
    (p) => p.missed,
  );

  return {
    minCallsForRate: min,
    inbound: inboundCount,
    outbound: addUp(byDirection.get("out") ?? [], min, verdictCatalog),
    internal: addUp(byDirection.get("internal") ?? [], min, verdictCatalog),
    assistantHandled: customerLines.reduce((sum, l) => sum + l.handledBy.assistant + l.handledBy.assistant_then_human, 0),
    lines: customerLines,
    internalLine: lineCounts(byDirection.get("internal") ?? [])[0] ?? null,
    byHour,
    byOutcome: [...outcomes].map(([outcome, total]) => ({ outcome, total })),
    people: orderPeople(
      ofPerson.map(({ staffId, staffName, rows }) => ({ staffId, staffName, ...addUp(rows, min, verdictCatalog) })),
      canRankPeople,
      (p) => p.total,
    ),
    missed: {
      total: inboundCount.missed,
      peakHour: peakHour.missed > 0 ? { hour: peakHour.hour, missed: peakHour.missed } : null,
      topPerson: canRankPeople && missedPeople[0]?.staffId ? missedPeople[0] : null,
      people: missedPeople,
    },
    truncated: lines.truncated + hours.truncated + people.truncated,
  };
}
