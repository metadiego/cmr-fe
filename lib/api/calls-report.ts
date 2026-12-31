// The one calls report (cmr-be `GET statistics/calls`, docs/specs/call-analytics-handoff-fe.md «Paso 2»):
// calls → bookings → arrivals, cut by 1 to 3 dimensions. Hand-typed ahead of `gen:api`. One call center
// for every center: no X-Tenant-ID, the BE decides which rows a person reads.

import { apiFetch } from "./client";

export type CallsReportRow<M> = {
  /** The cut's own values; null = not known (a call nobody known took, a call with no assistant). */
  group: Record<string, string | null>;
  /** The names of the ids in `group` (people, centers…); null when there is nothing to name. */
  labels: Record<string, string | null>;
  /** Only when asked for; null on the row of no known person. */
  rank?: number | null;
} & M;

export type CallsReport<M> = {
  from: string;
  to: string;
  by: string[];
  /** Under this many calls a rate is null. */
  minCallsForRate: number;
  rows: CallsReportRow<M>[];
  total: M;
  /** Rows left out by `limit`. */
  truncated: number;
  /** unit=calls only (cmr-be PR #1014, docs/specs/callcenter-historia-del-numero.md): the segments of
   *  the missed counter, in the order they should be drawn. Never hardcode this list — read it from
   *  here, it names which `CallMeasures` field each segment sums. */
  missedVerdicts?: MissedVerdictCatalogEntry[];
};

/** A real missed call's final outcome (docs/specs/callcenter-historia-del-numero.md). */
export type MissedVerdict = "unattended" | "quick_hangup" | "called_back" | "answered_later";

export type MissedVerdictCatalogEntry = {
  verdict: MissedVerdict;
  /** The `CallMeasures` field this segment sums. */
  measure: "missedUnattended" | "missedQuickHangup" | "missedCalledBack" | "missedAnsweredLater";
  labelKey: string;
};

/** The measures of `unit=calls` this app reads. */
export type CallMeasures = {
  calls: number;
  answered: number;
  missed: number;
  avgTalkSeconds: number;
  /** Of `missed`, the ones since resolved: the customer called back and was answered, we called them
   *  back and they answered, or a callback was requested and it did not fail (cmr-be PR #998). The BE
   *  also sends `unresolved`/`resolvedRate` per row, but this app recomputes both the same way it
   *  already recomputes `missed`/`answerRate` from summed rows — never by averaging a rate. */
  recovered: number;
  /** Of `missed` INBOUND calls, split by what really happened (cmr-be PR #1014): sonó y nadie la
   *  atendió, colgó en pocos segundos, se le devolvió la llamada, o volvió a llamar y la atendieron.
   *  Only inbound calls carry a verdict; `missedNotInbound` is our own unanswered outbound/internal
   *  calls, always 0 on a `direction=in` row — it is not one of the counter's segments. The four
   *  segments add up to `missed` on an inbound row. */
  missedUnattended: number;
  missedQuickHangup: number;
  missedCalledBack: number;
  missedAnsweredLater: number;
  missedNotInbound: number;
};

/** The measures the operator performance report reads. The `operator*` ones credit a booking only to the
 *  person who created it: after a transfer, two people answered the call and one booked. */
export type OperatorCallMeasures = {
  calls: number;
  answered: number;
  operatorWithBooking: number;
  operatorBookings: number;
  operatorArrived: number;
};

/** The measures of `unit=bookings` this app reads. `arrived` = the patient came; `attended` = was seen. */
export type BookingMeasures = {
  bookings: number;
  arrived: number;
  attended: number;
  newBookings: number;
  newArrived: number;
  newAttended: number;
};

/** The measures the operator performance report reads of the appointments themselves. */
export type BookingOriginMeasures = Pick<BookingMeasures, "bookings" | "arrived">;

export type CallsPageFilters = { from: string; to: string; pbx?: string; line?: string; handledBy?: string };

export type CallsPageReports = {
  /** direction × line × handledBy: each call is in one row. */
  lines: CallsReport<CallMeasures>;
  /** hour × direction × outcome: each call is in one row. */
  hours: CallsReport<CallMeasures>;
  /** operator × direction: a transferred call is in one row per person who answered. */
  people: CallsReport<CallMeasures>;
};

/** Every row a cut can have: the BE's maximum. */
const ALL_ROWS = "2000";

/** Everything the call-center page counts, in three reads: each one goes through every call of the range. */
export async function getCallsPageReports(filters: CallsPageFilters): Promise<CallsPageReports> {
  const read = (by: string) => {
    const sp = new URLSearchParams({ by, direction: "in,out,internal", limit: ALL_ROWS });
    for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== "") sp.set(k, v);
    return apiFetch<CallsReport<CallMeasures>>(`/statistics/calls?${sp.toString()}`, {}, null);
  };
  const [lines, hours, people] = await Promise.all([
    read("direction,line,handledBy"),
    read("hour,direction,outcome"),
    read("operator,direction"),
  ]);
  return { lines, hours, people };
}

/**
 * The medical consultations the call-center operators booked, one row per operator, by the day of the
 * visit. `rank` orders people by results: the BE refuses it without `callcenter.missed.assign`.
 */
export function getConsultationsByOperator(q: {
  from: string;
  to: string;
  centerIds?: readonly string[];
  staffIds?: readonly string[];
  rank: boolean;
}): Promise<CallsReport<BookingMeasures>> {
  const sp = new URLSearchParams({
    from: q.from,
    to: q.to,
    unit: "bookings",
    by: "bookedBy",
    consultationOnly: "true",
    operatorsOnly: "true",
    limit: ALL_ROWS,
  });
  if (q.rank) sp.set("rank", "true");
  if (q.centerIds?.length) sp.set("centerIds", q.centerIds.join(","));
  if (q.staffIds?.length) sp.set("staffIds", q.staffIds.join(","));
  return apiFetch<CallsReport<BookingMeasures>>(`/statistics/calls?${sp.toString()}`, {}, null);
}

/**
 * Customer calls by operator, and the same calls without that cut for the total. `callerType` = `new` when
 * nobody with that number had been seen at the clinic before the day of the call, else `follow_up`. The calls
 * the voice assistant took alone are nobody's performance: left out. `bookings` = the appointments each person
 * created in the range, by whose call they came from (`callOf`: `own` / `colleague` / `assistant` / `none`, they said how / `unknown`).
 */
export async function getOperatorPerformanceReports(range: { from: string; to: string }): Promise<{
  byOperator: CallsReport<OperatorCallMeasures>;
  whole: CallsReport<OperatorCallMeasures>;
  bookings: CallsReport<BookingOriginMeasures>;
}> {
  const read = (by: string) => {
    const sp = new URLSearchParams({ ...range, by, handledBy: "human,assistant_then_human,nobody", limit: ALL_ROWS });
    return apiFetch<CallsReport<OperatorCallMeasures>>(`/statistics/calls?${sp.toString()}`, {}, null);
  };
  const created = new URLSearchParams({
    ...range,
    unit: "bookings",
    dates: "created",
    by: "bookedBy,callOf",
    limit: ALL_ROWS,
  });
  const [byOperator, whole, bookings] = await Promise.all([
    read("operator,direction,callerType"),
    read("direction,callerType"),
    apiFetch<CallsReport<BookingOriginMeasures>>(`/statistics/calls?${created.toString()}`, {}, null),
  ]);
  return { byOperator, whole, bookings };
}

export type MissedCallWonBackBy = {
  at: string;
  kind: string;
  staffId: string | null;
  staffName: string | null;
  extension: string | null;
};

/** One missed customer call behind the counter, as `GET statistics/calls/missed` lists it. */
export type MissedCallItem = {
  /** Its journey: what `getCallNumberHistory` takes. */
  callId: string;
  startedAt: string | null;
  number: string | null;
  line: string;
  channel: string;
  /** Null when the patient is of a center where the reader has no `patients.read`: shown all the same,
   *  without a link to the ficha. */
  patientId: string | null;
  patientName: string | null;
  operators: (string | null)[];
  operatorNames: (string | null)[];
  verdict: MissedVerdict;
  labelKey: string;
  wonBackBy: MissedCallWonBackBy | null;
};

export type MissedCallsByVerdict = { verdict: MissedVerdict; labelKey: string; calls: number };

export type MissedCallsReport = {
  from: string;
  to: string;
  missed: number;
  /** Every missed call of the read, by verdict — the counter's own segments. Never narrowed by `verdict`. */
  byVerdict: MissedCallsByVerdict[];
  /** Rows matching `verdict`, if asked for; else the same as `missed`. */
  total: number;
  truncated: number;
  items: MissedCallItem[];
};

export type MissedCallsFilters = {
  from: string;
  to: string;
  pbx?: string;
  line?: string;
  handledBy?: string;
  /** Narrows the rows; `byVerdict` always counts every missed call of the read. */
  verdict?: readonly MissedVerdict[];
  /** Default 200, at most 2000 (the BE's own ceiling). */
  limit?: number;
};

/**
 * The calls behind the «missed» counter (cmr-be PR #1014, docs/specs/callcenter-historia-del-numero.md
 * §2): the SAME filters as the stats card, plus which verdicts to list. Never send `by`/`unit`/`sort`/
 * `rank` here — the BE's `CallsMissedQueryDto` omits them and answers 400.
 */
export function getMissedCalls(filters: MissedCallsFilters): Promise<MissedCallsReport> {
  const sp = new URLSearchParams({ from: filters.from, to: filters.to, limit: String(filters.limit ?? 200) });
  if (filters.pbx) sp.set("pbx", filters.pbx);
  if (filters.line) sp.set("line", filters.line);
  if (filters.handledBy) sp.set("handledBy", filters.handledBy);
  if (filters.verdict?.length) sp.set("verdict", filters.verdict.join(","));
  return apiFetch<MissedCallsReport>(`/statistics/calls/missed?${sp.toString()}`, {}, null);
}
