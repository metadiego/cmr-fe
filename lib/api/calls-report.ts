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
