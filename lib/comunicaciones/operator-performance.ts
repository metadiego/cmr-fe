import type { CallsReport, CallsReportRow, OperatorCallMeasures } from "../api/calls-report.ts";

// The operator performance report (cmr-be docs/specs/operator-performance-report.md): one row per phone
// operator, folded from `statistics/calls` cut by operator × direction × callerType. Pure.

/** Calls answered, the appointments this person created in them (one call can book two people), the % of the
 *  calls that got at least one, and how many of the appointments arrived. */
export type Conversion = { answered: number; appointments: number; rate: number | null; arrived: number };
export type PerformanceCounts = {
  inboundAnswered: number;
  newCallers: Conversion;
  followUps: Conversion;
  outbound: Conversion & { calls: number };
  /** Appointments created: the sum of the three blocks. */
  appointments: number;
  arrived: number;
};
/** `staffId` null = the calls of no known person. */
export type PerformanceRow = PerformanceCounts & { staffId: string | null; name: string | null };
export type OperatorPerformance = { people: PerformanceRow[]; total: PerformanceCounts | null };

type Row = CallsReportRow<OperatorCallMeasures>;

function conversion(rows: readonly Row[], minCallsForRate: number): Conversion {
  const answered = rows.reduce((s, r) => s + r.answered, 0);
  const booked = rows.reduce((s, r) => s + r.operatorWithBooking, 0);
  return {
    answered,
    appointments: rows.reduce((s, r) => s + r.operatorBookings, 0),
    rate: answered > 0 && answered >= minCallsForRate ? Math.round((booked / answered) * 1000) / 10 : null,
    arrived: rows.reduce((s, r) => s + r.operatorArrived, 0),
  };
}

/** Rows of ONE person (or of the whole call center): they share no call, so they add up. */
function countsOf(rows: readonly Row[], minCallsForRate: number): PerformanceCounts {
  const inbound = rows.filter((r) => r.group.direction === "in");
  const outbound = rows.filter((r) => r.group.direction === "out");
  return {
    inboundAnswered: inbound.reduce((s, r) => s + r.answered, 0),
    newCallers: conversion(inbound.filter((r) => r.group.callerType === "new"), minCallsForRate),
    followUps: conversion(inbound.filter((r) => r.group.callerType === "follow_up"), minCallsForRate),
    outbound: { calls: outbound.reduce((s, r) => s + r.calls, 0), ...conversion(outbound, minCallsForRate) },
    appointments: rows.reduce((s, r) => s + r.operatorBookings, 0),
    arrived: rows.reduce((s, r) => s + r.operatorArrived, 0),
  };
}

export function operatorPerformance(
  byOperator: CallsReport<OperatorCallMeasures>,
  /** The same calls without the operator cut: a transferred call is in two people's rows. */
  whole: CallsReport<OperatorCallMeasures>,
  canRankPeople: boolean,
): OperatorPerformance {
  const min = byOperator.minCallsForRate;
  const ofPerson = new Map<string | null, Row[]>();
  for (const r of byOperator.rows) {
    const id = r.group.operator ?? null;
    ofPerson.set(id, [...(ofPerson.get(id) ?? []), r]);
  }
  const people = [...ofPerson]
    .map(([staffId, rows]) => ({ staffId, name: rows[0].labels.operator ?? null, ...countsOf(rows, min) }))
    // Someone whose only calls were missed has nothing to show here.
    .filter((p) => p.inboundAnswered > 0 || p.outbound.calls > 0)
    .sort(
      (a, b) =>
        Number(a.staffId === null) - Number(b.staffId === null) ||
        (canRankPeople ? b.appointments - a.appointments : 0) ||
        (a.name ?? "\uffff").localeCompare(b.name ?? "\uffff"),
    );
  return { people, total: people.length > 1 ? countsOf(whole.rows, min) : null };
}

/** The counts in on-screen order, a rate as its number or empty. */
const cells = (c: PerformanceCounts): (string | number)[] => [
  c.inboundAnswered,
  ...[c.newCallers, c.followUps].flatMap((g) => [g.answered, g.appointments, g.rate ?? "", g.arrived]),
  c.outbound.calls,
  c.outbound.answered,
  c.outbound.appointments,
  c.outbound.rate ?? "",
  c.outbound.arrived,
  c.appointments,
  c.arrived,
];

/** `t` = the translator of `reports.operatorPerformance`. */
export function performanceCsv({ people, total }: OperatorPerformance, t: (key: string) => string): (string | number)[][] {
  const group = (name: string, cols: string[]) => cols.map((c) => `${t(`group.${name}`)}: ${t(`col.${c}`)}`);
  return [
    [
      t("col.operator"),
      ...group("inbound", ["taken"]),
      ...group("newCallers", ["calls", "appointments", "rate", "arrived"]),
      ...group("followUps", ["calls", "appointments", "rate", "arrived"]),
      ...group("outbound", ["made", "answered", "appointments", "rate", "arrived"]),
      ...group("appointments", ["created", "arrived"]),
    ],
    ...people.map((p) => [p.name ?? t("unknownPerson"), ...cells(p)]),
    ...(total ? [[t("total"), ...cells(total)]] : []),
  ];
}
