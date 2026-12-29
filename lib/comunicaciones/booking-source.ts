// «Which call did this appointment come from?» (call analytics step 1, handoff
// docs/specs/call-analytics-handoff-fe.md; BE spec cmr-be/docs/specs/call-analytics.md §4.1 and §6).
// Pure logic only: who gets asked is the BE's call (`ask`), never decided here by role.

import type { BookingResult } from "../agenda/booking/booking-result.ts";

/** One of the caller's own answered calls of today (`GET callcenter/my-calls/today`). */
export type MyCall = {
  callId: string;
  /** The other party, E.164; null when the number was withheld. */
  number: string | null;
  direction: "entrante" | "saliente";
  answeredAt: string;
  /** The number is one of the booked patient's phones (only meaningful with `patientId`). */
  isPatientNumber: boolean;
};

/**
 * The call the caller is on right now (BE §4.1.1). A call reaches the lists below only when it ends, so this
 * is the only way to point at it; it has no call id yet and the BE ties the pick to it once it ends.
 */
export type CurrentCall = {
  number: string | null;
  direction: "entrante" | "saliente";
  startedAt: string | null;
  isPatientNumber: boolean;
  /** Null while the call is still live; a timestamp once the operator hung up but the call record
   *  has not arrived yet (BE §4.1.1, up to `bookingWindowMinutes`) — the modal then calls it «the
   *  call I just ended» instead of «in progress», though it is picked the same way. */
  endedAt: string | null;
  /** True for an outbound call whose dialed number the switchboard hasn't reported yet (BE PR #999,
   *  cmr-be/docs/specs/callcenter-saliente-en-vivo.md): `number` is null and `direction` is
   *  `"saliente"`, but unlike a withheld inbound number this one arrives ~90s later with the call
   *  record — the modal reads «número pendiente» instead of «número oculto», not a dead end. */
  numberPending?: boolean;
};

export type MyCallsToday = {
  /** False → show nothing (no write key, or not staff). */
  ask: boolean;
  /** Their call in progress («La llamada en curso»), or null. */
  current: CurrentCall | null;
  lastReceived: MyCall | null;
  lastMade: MyCall | null;
  /** Patient's numbers first, then newest; rendered in this order. */
  today: MyCall[];
};

export type BookingSourceChoice = "last_received" | "last_made" | "other_today" | "current" | "none";

/** The `PUT callcenter/booking-sources/:appointmentId` body. */
export type BookingSourceBody = { callId: string | null; choice: BookingSourceChoice };

/** What the operator picked in the modal; `other_today` carries the chosen row. */
export type SourcePick =
  | { choice: "last_received" }
  | { choice: "last_made" }
  | { choice: "other_today"; callId: string }
  | { choice: "current" }
  | { choice: "none" };

/**
 * The appointments a booking result asks about: only a NEW booking (`booked`; a reschedule keeps the
 * original's source, `upcoming` is a reprint) and only its medical appointments with an id (service
 * sessions are not tied to calls). Empty → the modal never shows and the API is not called.
 */
export function bookingSourceTargets(result: BookingResult): string[] {
  if (result.mode !== "booked" || !result.patient.id) return [];
  const ids = result.items.filter((i) => i.kind === "medical" && i.id).map((i) => i.id!);
  return [...new Set(ids)];
}

/** Whether the current call has already ended (BE §4.1.1): the modal then reads «the call I just
 *  ended» instead of «in progress», everything else about the pick stays the same. */
export function isJustEndedCall(call: CurrentCall): boolean {
  return call.endedAt !== null;
}

/** Whether to read the missing number as «número pendiente» (BE PR #999) rather than «número oculto»:
 *  only for an outbound call still waiting on its call record, never for a withheld inbound number. */
export function numberPendingShown(call: Pick<CurrentCall, "number" | "numberPending">): boolean {
  return call.number === null && !!call.numberPending;
}

/**
 * Which options the modal lists: «La llamada en curso» only during a call, each «last» only when there is
 * one, «other» only with calls today.
 */
export function sourceOptions(calls: MyCallsToday): {
  current: boolean;
  lastReceived: boolean;
  lastMade: boolean;
  otherToday: boolean;
} {
  return {
    current: !!calls.current,
    lastReceived: !!calls.lastReceived,
    lastMade: !!calls.lastMade,
    otherToday: calls.today.length > 0,
  };
}

/**
 * No call to point at (none in progress, none received, none made, none today): the question is not shown
 * (owner, 23-dec), and nothing is saved, so the BE's own guess decides.
 */
export function noCallsToday(calls: MyCallsToday): boolean {
  return !calls.current && !calls.lastReceived && !calls.lastMade && calls.today.length === 0;
}

/** The request body for a pick, or null when the pick points at a call the list no longer has. */
export function pickBody(pick: SourcePick, calls: MyCallsToday): BookingSourceBody | null {
  switch (pick.choice) {
    case "last_received":
      return calls.lastReceived ? { callId: calls.lastReceived.callId, choice: "last_received" } : null;
    case "last_made":
      return calls.lastMade ? { callId: calls.lastMade.callId, choice: "last_made" } : null;
    case "other_today":
      return calls.today.some((c) => c.callId === pick.callId) ? { callId: pick.callId, choice: "other_today" } : null;
    case "current":
      return calls.current ? { callId: null, choice: "current" } : null;
    case "none":
      return { callId: null, choice: "none" };
  }
}

/** An ApiError-like value; 409 = two saves of the same pick at once. */
type MaybeStatus = { status?: unknown };

/**
 * Saves one pick on every appointment of the booking (one modal per booking, not per appointment), one
 * PUT each, in order. A 409 is retried once; any other error stops and is thrown, so the modal stays
 * open and shows it. A second save simply repeats every PUT: the BE replaces an earlier pick.
 */
export async function saveBookingSource(
  ids: readonly string[],
  body: BookingSourceBody,
  put: (appointmentId: string, body: BookingSourceBody) => Promise<unknown>,
): Promise<void> {
  for (const id of ids) {
    try {
      await put(id, body);
    } catch (err) {
      if ((err as MaybeStatus | null)?.status !== 409) throw err;
      await put(id, body);
    }
  }
}

/** The modal is ONE radio group: the options plus, under «Otra llamada de hoy», one row per call. */
const CALL_ROW = "call:";

/** The radio value of a row of «Otra llamada de hoy». */
export function callRowValue(callId: string): string {
  return CALL_ROW + callId;
}

/** True while the list of today's calls is open: «Otra llamada de hoy» or one of its rows is chosen. */
export function otherTodayOpen(value: string | null): boolean {
  return value === "other_today" || !!value?.startsWith(CALL_ROW);
}

/**
 * The pick behind a radio value; null while nothing is chosen or «Otra llamada de hoy» is open with
 * no call chosen yet (then «Guardar» stays off).
 */
export function pickFromValue(value: string | null): SourcePick | null {
  if (value === "current" || value === "last_received" || value === "last_made" || value === "none") {
    return { choice: value };
  }
  if (value?.startsWith(CALL_ROW) && value.length > CALL_ROW.length) {
    return { choice: "other_today", callId: value.slice(CALL_ROW.length) };
  }
  return null;
}
