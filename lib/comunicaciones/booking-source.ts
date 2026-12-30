// «Which call did this appointment come from?» (call analytics step 1, handoff
// docs/specs/call-analytics-handoff-fe.md; BE specs cmr-be/docs/specs/booking-call-picker.md and
// call-analytics.md §4.1, §6).
// Pure logic only: who gets asked is the BE's call (`ask`), never decided here by role.

import type { BookingResult } from "../agenda/booking/booking-result.ts";
import type { PhonePayload } from "../patients/phone-list.ts";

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

/** A call of today with a number of the patient that someone else answered. */
export type ColleagueCall = MyCall & { answeredBy: string | null };

export type MyCallsToday = {
  /** False → show nothing: no write key, not staff, or the BE already knows which call it was. */
  ask: boolean;
  /** Their call in progress («La llamada en curso»), or null. */
  current: CurrentCall | null;
  lastReceived: MyCall | null;
  lastMade: MyCall | null;
  /** Newest first. */
  today: MyCall[];
  /** Newest first. */
  colleagues?: ColleagueCall[];
};

export type BookingSourceChoice =
  | "last_received"
  | "last_made"
  | "other_today"
  | "current"
  | "colleague"
  | "not_listed"
  | "none";

/** How an appointment that came from no call was made, in on-screen order. */
export const NONE_REASONS = ["whatsapp", "in_person", "other_day", "colleague", "other"] as const;
export type NoneReason = (typeof NONE_REASONS)[number];

/** The `PUT callcenter/booking-sources/:appointmentId` body. */
export type BookingSourceBody = {
  callId: string | null;
  choice: BookingSourceChoice;
  reason?: NoneReason;
  /** Only and always with reason `other`. */
  reasonNote?: string;
};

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

/** Whether to read the missing number as «número pendiente» (BE PR #999) rather than «número oculto»:
 *  only for an outbound call still waiting on its call record, never for a withheld inbound number. */
export function numberPendingShown(call: Pick<CurrentCall, "number" | "numberPending">): boolean {
  return call.number === null && !!call.numberPending;
}

/** One line of the list: the call in progress (or just ended), one of theirs, or a colleague's. */
export type SourceRow = {
  /** The radio value. */
  value: string;
  kind: "current" | "mine" | "colleague";
  /** Null on the current call: it has no id yet. */
  callId: string | null;
  number: string | null;
  numberPending: boolean;
  direction: MyCall["direction"];
  /** Still going on: «en curso» instead of a time. */
  live: boolean;
  /** When it was answered, or when the call just finished ended. */
  at: string | null;
  isPatientNumber: boolean;
  /** Who took a colleague's call. */
  answeredBy: string | null;
};

/** The value of «La llamada no aparece en la lista». */
export const NOT_LISTED = "not_listed";
/** How many calls show before «Ver más llamadas de hoy». */
export const FIRST_ROWS = 5;

/** Every call that can be picked: the current one on top, then all of today's, newest first. */
export function sourceRows(calls: MyCallsToday): SourceRow[] {
  const row = (c: MyCall, kind: SourceRow["kind"], answeredBy: string | null = null): SourceRow => ({
    value: `call:${c.callId}`,
    kind,
    callId: c.callId,
    number: c.number,
    numberPending: false,
    direction: c.direction,
    live: false,
    at: c.answeredAt,
    isPatientNumber: c.isPatientNumber,
    answeredBy,
  });
  const ended = [
    ...calls.today.map((c) => row(c, "mine")),
    ...(calls.colleagues ?? []).map((c) => row(c, "colleague", c.answeredBy)),
  ].sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!));
  const { current } = calls;
  if (!current) return ended;
  return [
    {
      value: "current",
      kind: "current",
      callId: null,
      number: current.number,
      numberPending: numberPendingShown(current),
      direction: current.direction,
      live: current.endedAt === null,
      at: current.endedAt ?? current.startedAt,
      isPatientNumber: current.isPatientNumber,
      answeredBy: null,
    },
    ...ended,
  ];
}

/**
 * The rows shown before «Ver más llamadas de hoy»: the newest ones, and always the current call and the ones
 * with a number of the patient, however old. The order never changes.
 */
export function firstRows(rows: readonly SourceRow[]): SourceRow[] {
  const always = (r: SourceRow) => r.kind === "current" || r.isPatientNumber;
  let room = Math.max(0, FIRST_ROWS - rows.filter(always).length);
  return rows.filter((r) => always(r) || room-- > 0);
}

/** Whole minutes since `at`, under one hour; null = show the time of day instead. */
export function minutesAgo(at: string, now: number): number | null {
  const minutes = Math.max(0, Math.floor((now - Date.parse(at)) / 60_000));
  return minutes < 60 ? minutes : null;
}

/**
 * The number to offer for the patient's record: the picked call was with one that is not there. Null when it
 * is hidden, pending or already theirs.
 */
export function numberToAdd(row: SourceRow | null): string | null {
  return row && !row.isPatientNumber ? row.number : null;
}

/** The phone list a patient edit sends to add a number at the end; null when they already have it. */
export function phonesWith(
  phones: readonly { number: string; label: PhonePayload["label"]; whatsapp: boolean; primary: boolean }[],
  number: string,
): PhonePayload[] | null {
  if (phones.some((p) => p.number === number)) return null;
  return [
    ...phones.map(({ number: n, label, whatsapp, primary }) => ({ number: n, label, whatsapp, primary })),
    { number, label: null, whatsapp: false, primary: phones.length === 0 },
  ];
}

/**
 * No call to point at (none in progress, none of mine today, none of a colleague with the patient): the question is not shown
 * (owner, 23-dec), and nothing is saved, so the BE's own guess decides.
 */
export function noCallsToday(calls: MyCallsToday): boolean {
  return !calls.current && calls.today.length === 0 && !calls.colleagues?.length;
}

/** The request body for a chosen line, or null while nothing (that is still listed) is chosen. */
export function pickBody(value: string | null, calls: MyCallsToday): BookingSourceBody | null {
  if (value === NOT_LISTED) return { callId: null, choice: "not_listed" };
  const row = sourceRows(calls).find((r) => r.value === value);
  if (!row) return null;
  if (row.kind === "current") return { callId: null, choice: "current" };
  if (row.kind === "colleague") return { callId: row.callId, choice: "colleague" };
  const choice =
    row.callId === calls.lastReceived?.callId
      ? "last_received"
      : row.callId === calls.lastMade?.callId
        ? "last_made"
        : "other_today";
  return { callId: row.callId, choice };
}

/** The request body of «No salió de una llamada», or null until the reason is complete. */
export function noneBody(reason: NoneReason | null, note: string): BookingSourceBody | null {
  if (!reason) return null;
  if (reason !== "other") return { callId: null, choice: "none", reason };
  return note.trim() ? { callId: null, choice: "none", reason, reasonNote: note.trim() } : null;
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
