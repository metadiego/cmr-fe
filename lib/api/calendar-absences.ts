// Calendar vacations / leave → available staff (BE #558, docs/specs/ausencias-del-calendario-handoff.md).
// The staff keep writing in the calendar; the screen offers a pre-filled chip accepted with one click.
// Field names read from the real v2 responses (Caguas, 11-nov).
import { apiFetch, oneCenterPath, tenantOf } from "./client";
import type { CalendarioEvento } from "./calendario";
import type { CenterChoice } from "@/lib/clinic-read-scope";

export type AbsenceKind = "vacation" | "leave";

// Whether the calendar's own reading of an absence counts (cmr-be#907, owner 15-dic-2026: «si están
// allí esas ausencias deben considerarse como ausencia y si NO se están considerando dejarlo muy claro
// a la vista»). `blocking: true` is the only status the agenda actually honors; every other status is
// painted red in the grid and the review list (see lib/calendario/absence.ts's `isRedAbsence`).
export type AbsenceStatus =
  | "blocking"
  | "notLinked"
  | "staffNotIdentified"
  | "ambiguousStaff"
  | "staffNotInCenter"
  | "dismissed";

export interface AbsenceState {
  status: AbsenceStatus;
  blocking: boolean;
  labelKey: string;
  reasonKey: string | null;
  staffId: string | null;
  staffName: string | null;
  candidates: Array<{ id: string; name: string }>;
  dismissedBy: string | null;
  dismissedByName: string | null;
  dismissedAt: string | null;
}
export interface LinkedAbsence {
  id: string;
  staffId: string;
  staffName: string | null;
  kind: AbsenceKind;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
}
export interface AbsenceSuggestion {
  staffId: string | null;
  staffName: string | null;
  candidates: Array<{ id: string; name: string }>;
  kind: AbsenceKind;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  confidence: "high" | "low";
  reasonKey: string | null;
}
// `absenceState` lives on `CalendarioEvento` itself (lib/api/calendario.ts): the BE puts it on every
// real event `GET calendar/events` returns, not just the link/dismiss responses these two types wrap.
export type EventWithAbsence = CalendarioEvento & { absence?: LinkedAbsence | null; absenceSuggestion?: AbsenceSuggestion | null };
export type ReviewRow = CalendarioEvento & { suggestion: AbsenceSuggestion | null; absenceDismissed?: boolean };

export interface LinkAbsenceBody {
  staffId: string;
  kind: AbsenceKind;
  startTime?: string;
  endTime?: string;
}

/** Accept: the event becomes that person's absence (calendario.absences in the event's center). */
export function linkEventAbsence(eventId: string, body: LinkAbsenceBody, centerId?: string | null): Promise<EventWithAbsence> {
  return apiFetch(`/calendar/events/${encodeURIComponent(eventId)}/absence`, { method: "PUT", body: JSON.stringify(body) }, centerId ?? undefined);
}
/** «No es ausencia» / remove the link: the event leaves the review list. */
export function dismissEventAbsence(eventId: string, centerId?: string | null): Promise<unknown> {
  return apiFetch(`/calendar/events/${encodeURIComponent(eventId)}/absence`, { method: "DELETE" }, centerId ?? undefined);
}

/** What a title seems to say, while typing; writes nothing. null = not an absence. */
export function suggestAbsence(
  q: { titulo: string; dia: string; diaFin?: string | null; hora?: string | null; horaFin?: string | null; centroId?: string | null },
): Promise<AbsenceSuggestion | null> {
  const sp = new URLSearchParams({ titulo: q.titulo, dia: q.dia });
  if (q.diaFin) sp.set("diaFin", q.diaFin);
  if (q.hora) sp.set("hora", q.hora);
  if (q.horaFin) sp.set("horaFin", q.horaFin);
  if (q.centroId) sp.set("centroId", q.centroId);
  return apiFetch<AbsenceSuggestion | null>(`/calendar/absences/suggestion?${sp.toString()}`, {}, q.centroId ?? undefined);
}

/** Events that look like an absence and are neither linked nor dismissed, from `desde`. `includeDismissed`
 * also lists the ones someone dismissed (with who and when, absenceState.status = "dismissed"). */
export async function listAbsenceReview(
  desde: string,
  hasta: string | undefined,
  choice: CenterChoice,
  includeDismissed?: boolean,
): Promise<ReviewRow[]> {
  const sp = new URLSearchParams({ from: desde });
  if (hasta) sp.set("to", hasta);
  if (includeDismissed) sp.set("includeDismissed", "true");
  const rows = await apiFetch<ReviewRow[]>(await oneCenterPath(`/calendar/absences/review?${sp.toString()}`, choice), {}, tenantOf(choice));
  return Array.isArray(rows) ? rows : [];
}

/** One event `linkPendingAbsences` would link (or did, when `dryRun: false`). */
export interface LinkedPendingAbsence {
  eventId: string;
  clinicId: string;
  title: string;
  staffId: string;
  staffName: string | null;
  kind: AbsenceKind;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
}
/** One event `linkPendingAbsences` left alone, and why. */
export interface SkippedPendingAbsence {
  eventId: string;
  clinicId: string;
  title: string;
  day: string;
  status: AbsenceStatus | null;
  reasonKey: string | null;
}
export interface PendingLinkResult {
  dryRun: boolean;
  linked: LinkedPendingAbsence[];
  skipped: SkippedPendingAbsence[];
}

/** «Ligar todas las seguras»: every review row that would link on its own (desde §review). `dryRun`
 * (default true) only reports what would happen; false actually links them. */
export async function linkPendingAbsences(
  desde: string,
  hasta: string | undefined,
  dryRun: boolean,
  choice: CenterChoice,
): Promise<PendingLinkResult> {
  // centerIds travels in the BODY here (the endpoint reads @Body, not @Query) — reuse oneCenterPath's
  // scope resolution and lift its querystring value back out, rather than re-deriving it by hand.
  const withCenters = await oneCenterPath("/calendar/absences/link-pending", choice);
  const qs = withCenters.includes("?") ? withCenters.split("?")[1] : "";
  const centerIds = qs ? new URLSearchParams(qs).get("centerIds")?.split(",") : undefined;
  const body: Record<string, unknown> = { desde, dryRun };
  if (hasta) body.hasta = hasta;
  if (centerIds?.length) body.centerIds = centerIds;
  return apiFetch<PendingLinkResult>(
    "/calendar/absences/link-pending",
    { method: "POST", body: JSON.stringify(body) },
    tenantOf(choice),
  );
}
