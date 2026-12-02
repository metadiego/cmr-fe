// Booking a patient whose record lives in another center (cmr-be #803, handoff
// docs/specs/patient-from-another-center-on-booking-handoff-fe.md). The first save answers
// 409 PATIENT_IN_OTHER_CENTER with a preview; the person picks "move" or "merge into a match", and
// the SAME POST is repeated with `patientTransfer`. Everything here is pure so it is tested in lib/.
// The 409 body arrives untranslated (`record`, not `medicalRecordNumber`).

import { ApiError, type ApiWarning } from "../api/types.ts";
import { CONFIRMATION_DECLINED } from "../api/confirm-action.ts";
import type { PatientMergeBlocking, PatientPastReports } from "../api/patient-merge.ts";

export type TransferPatient = { id: string; name: string; record: string | null; centerId: string; centerName: string };
export type TransferMerge = { moves: unknown[]; blocking: PatientMergeBlocking[]; pastReports: PatientPastReports | null };
export type TransferMatch = {
  id: string;
  name: string;
  record: string | null;
  birthDate: string | null;
  phone: string | null;
  strength: "strong" | "name";
  /** null = the BE says this pair cannot be merged. */
  merge: TransferMerge | null;
};
export type PendingTherapy = { packageId: string; productName: string; pending: number };
export type OriginAppointment = { id: string; date: string; time: string | null; status: string | null; typeName: string | null };
export type TransferPreview = {
  patient: TransferPatient;
  destination: { centerId: string; centerName: string };
  matches: TransferMatch[];
  pendingTherapies: PendingTherapy[];
  liveAppointmentsInOrigin: OriginAppointment[];
  canConfirm: { move: boolean; merge: boolean };
};

export const PATIENT_IN_OTHER_CENTER = "PATIENT_IN_OTHER_CENTER";
export const PATIENT_MOVED_BOOKING_FAILED = "PATIENT_MOVED_BOOKING_FAILED";
export const PATIENT_TRANSFERRED = "PATIENT_TRANSFERRED";
export const PATIENT_TRANSFER_CANCELLATIONS_FAILED = "PATIENT_TRANSFER_CANCELLATIONS_FAILED";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function parseMerge(v: unknown): TransferMerge | null {
  if (!isObj(v)) return null;
  const blocking = arr(v.blocking)
    .filter(isObj)
    .map((b) => ({ code: str(b.code) ?? "", labelKey: str(b.labelKey) ?? undefined, message: str(b.message) ?? undefined }));
  const pr = isObj(v.pastReports) ? v.pastReports : null;
  const pastReports: PatientPastReports | null = pr
    ? {
        sharedDays: num(pr.sharedDays),
        sharedMonths: arr(pr.sharedMonths).filter((m): m is string => typeof m === "string"),
        sharedYears: arr(pr.sharedYears).filter((y): y is number => typeof y === "number"),
        firstDuplicate: str(pr.firstDuplicate),
        firstTarget: str(pr.firstTarget),
        changesNewVsFollowUp: pr.changesNewVsFollowUp === true,
        changesPastPatientCounts: pr.changesPastPatientCounts === true,
      }
    : null;
  return { moves: arr(v.moves), blocking, pastReports };
}

/** The 409 body as a typed preview, or null when it is not one (missing patient or destination). */
export function parseTransferPreview(data: unknown): TransferPreview | null {
  if (!isObj(data) || !isObj(data.patient) || !isObj(data.destination)) return null;
  const p = data.patient;
  const d = data.destination;
  const patientId = str(p.id);
  const destId = str(d.centerId);
  if (!patientId || !destId) return null;
  const matches: TransferMatch[] = arr(data.matches)
    .filter(isObj)
    .filter((m) => !!str(m.id))
    .map((m) => ({
      id: str(m.id)!,
      name: str(m.name) ?? "",
      record: str(m.record),
      birthDate: str(m.birthDate),
      phone: str(m.phone),
      strength: m.strength === "strong" ? ("strong" as const) : ("name" as const),
      merge: parseMerge(m.merge),
    }));
  // Strong first (the BE already sorts; a stable sort keeps its order inside each group).
  matches.sort((a, b) => (a.strength === b.strength ? 0 : a.strength === "strong" ? -1 : 1));
  const cc = isObj(data.canConfirm) ? data.canConfirm : {};
  return {
    patient: {
      id: patientId,
      name: str(p.name) ?? "",
      record: str(p.record),
      centerId: str(p.centerId) ?? "",
      centerName: str(p.centerName) ?? "",
    },
    destination: { centerId: destId, centerName: str(d.centerName) ?? "" },
    matches,
    pendingTherapies: arr(data.pendingTherapies)
      .filter(isObj)
      .map((t) => ({ packageId: str(t.packageId) ?? "", productName: str(t.productName) ?? "", pending: num(t.pending) })),
    liveAppointmentsInOrigin: arr(data.liveAppointmentsInOrigin)
      .filter(isObj)
      .filter((a) => !!str(a.id))
      .map((a) => ({ id: str(a.id)!, date: str(a.date) ?? "", time: str(a.time), status: str(a.status), typeName: str(a.typeName) })),
    canConfirm: { move: cc.move === true, merge: cc.merge === true },
  };
}

/** The preview carried by a PATIENT_IN_OTHER_CENTER error; null for any other error. */
export function transferPreviewOf(err: unknown): TransferPreview | null {
  return err instanceof ApiError && err.code === PATIENT_IN_OTHER_CENTER ? parseTransferPreview(err.data) : null;
}

// ---- the person's choice ---------------------------------------------------------------------

export type TransferChoice = { mode: "move" } | { mode: "merge"; matchId: string };
export type MergeUnavailable = "noPermission" | "notMergeable" | "blocked";

/** Why «Merge with this one» is disabled for a match; null when it can be chosen. */
export function mergeUnavailable(preview: TransferPreview, match: TransferMatch): MergeUnavailable | null {
  if (!preview.canConfirm.merge) return "noPermission";
  if (!match.merge) return "notMergeable";
  if (match.merge.blocking.length > 0) return "blocked";
  return null;
}

export function chosenMatch(preview: TransferPreview, choice: TransferChoice): TransferMatch | null {
  return choice.mode === "merge" ? (preview.matches.find((m) => m.id === choice.matchId) ?? null) : null;
}

/** The chosen merge changes past-period patient counts: the acknowledgement is required. */
export function needsPastReportAccept(preview: TransferPreview, choice: TransferChoice): boolean {
  return !!chosenMatch(preview, choice)?.merge?.pastReports?.changesPastPatientCounts;
}

export type TransferState = {
  preview: TransferPreview;
  choice: TransferChoice;
  acceptPast: boolean;
  acceptCancellations: boolean;
};
export type TransferField = "acceptCancellations" | "acceptPastImpact";
export type TransferBlock = "moveNotAllowed" | MergeUnavailable;

/** Unticked acknowledgements, in on-screen order (past reports sit above the cancellations). */
export function transferMissing(s: TransferState): TransferField[] {
  const out: TransferField[] = [];
  if (needsPastReportAccept(s.preview, s.choice) && !s.acceptPast) out.push("acceptPastImpact");
  if (s.preview.liveAppointmentsInOrigin.length > 0 && !s.acceptCancellations) out.push("acceptCancellations");
  return out;
}

/** Why the chosen action cannot run at all; null when it can. */
export function transferBlock(s: TransferState): TransferBlock | null {
  if (s.choice.mode === "move") return s.preview.canConfirm.move ? null : "moveNotAllowed";
  const match = chosenMatch(s.preview, s.choice);
  return match ? mergeUnavailable(s.preview, match) : "notMergeable";
}

export type PatientTransferPayload =
  | { mode: "move" }
  | { mode: "merge"; intoPatientId: string; acceptPastReportImpact?: true };

/** The `patientTransfer` the retry sends: `intoPatientId` only on merge, the acceptance only when required and given. */
export function buildPatientTransfer(s: Omit<TransferState, "acceptCancellations">): PatientTransferPayload {
  if (s.choice.mode === "move") return { mode: "move" };
  return needsPastReportAccept(s.preview, s.choice) && s.acceptPast
    ? { mode: "merge", intoPatientId: s.choice.matchId, acceptPastReportImpact: true }
    : { mode: "merge", intoPatientId: s.choice.matchId };
}

// ---- the retry's failure -----------------------------------------------------------------------

/** Shown inside the dialog; it stays open and nothing is lost. */
const IN_DIALOG = new Set([
  "PATIENT_TRANSFER_ORIGIN_APPOINTMENT_LOCKED",
  "PATIENT_TRANSFER_NOT_ALLOWED",
  "PATIENT_TRANSFER_INVALID_TARGET",
  "PATIENT_MERGE_CONFLICT",
  "PATIENT_MERGE_CHANGES_PAST_REPORTS",
  "PATIENT_MERGE_SAME",
]);

export type RetryFailure =
  | { kind: "reopen"; preview: TransferPreview }
  | { kind: "movedBookingFailed"; patientId: string | null; cause: { code: string; message: string; labelKey?: string } }
  | { kind: "declined" }
  | { kind: "inDialog" }
  | { kind: "passThrough" };

/** What the hook does with an error from the retry (handoff §3). */
export function classifyRetryError(err: unknown): RetryFailure {
  if (!(err instanceof ApiError)) return { kind: "passThrough" };
  if (err.code === CONFIRMATION_DECLINED) return { kind: "declined" };
  if (err.code === PATIENT_IN_OTHER_CENTER) {
    const preview = parseTransferPreview(err.data);
    return preview ? { kind: "reopen", preview } : { kind: "passThrough" };
  }
  if (err.code === PATIENT_MOVED_BOOKING_FAILED) {
    const data = err.data ?? {};
    const transfer = isObj(data.transfer) ? data.transfer : {};
    const cause = isObj(data.cause) ? data.cause : {};
    return {
      kind: "movedBookingFailed",
      patientId: str(transfer.patientId),
      cause: { code: str(cause.code) ?? "", message: str(cause.message) ?? err.message, labelKey: str(cause.labelKey) ?? undefined },
    };
  }
  return IN_DIALOG.has(err.code) ? { kind: "inDialog" } : { kind: "passThrough" };
}

/** The blocking list a PATIENT_MERGE_CONFLICT carries (empty for anything else). */
export function mergeConflictBlocking(err: unknown): PatientMergeBlocking[] {
  if (!(err instanceof ApiError) || err.code !== "PATIENT_MERGE_CONFLICT") return [];
  return parseMerge({ blocking: err.data?.blocking })?.blocking ?? [];
}

/** The schedule-conflict 400 (no registered code: dispatched by labelKey, as the BE sends it). */
export function isScheduleConflict(err: unknown): boolean {
  return err instanceof ApiError && err.labelKey === "citas.conflicto_horario";
}

// ---- the success advisories ----------------------------------------------------------------------

/** The patient the appointment was booked for: the advisory's (merge survivor), else the saved row's. */
export function bookedPatientId(advertencias: ApiWarning[], savedPatientId: string | null | undefined): string | null {
  const w = advertencias.find((a) => a.code === PATIENT_TRANSFERRED);
  return str(w?.patientId) ?? str(savedPatientId);
}

/**
 * The two transfer advisories rewritten as warnings `warningText` can render (labelKey + plain params);
 * every other warning passes through untouched. With nothing moved and nothing cancelled (she was
 * already there, a narrow race) the text is the quiet one. `describe` renders an origin appointment.
 */
export function transferWarnings(
  advertencias: ApiWarning[],
  preview: TransferPreview,
  describe: (a: OriginAppointment) => string,
): ApiWarning[] {
  const center = preview.destination.centerName;
  const origin = preview.patient.centerName;
  return advertencias.map((w) => {
    if (w.code === PATIENT_TRANSFERRED) {
      const packages = num(w.packagesTransferred);
      const cancelled = arr(w.appointmentsCancelled).length;
      return packages === 0 && cancelled === 0
        ? { code: w.code, labelKey: "appointments.patientTransferredQuiet", center }
        : { code: w.code, labelKey: "appointments.patientTransferred", center, origin, packages, cancelled };
    }
    if (w.code === PATIENT_TRANSFER_CANCELLATIONS_FAILED) {
      const list = arr(w.failures)
        .filter(isObj)
        .map((f) => {
          const known = preview.liveAppointmentsInOrigin.find((a) => a.id === f.appointmentId);
          return known ? describe(known) : (str(f.message) ?? str(f.appointmentId) ?? "");
        })
        .filter(Boolean)
        .join("; ");
      return { code: w.code, labelKey: "appointments.patientTransferCancellationsFailed", origin, list };
    }
    return w;
  });
}
