import { patientName } from "../../pacientes/display-name.ts";

export interface BookingResultItem {
  date: string;
  time: string;
  typeName: string;
  kind: "medical" | "service";
  doctor?: string | null;
  /** The moved appointment's old day; `time` absent when it had none (the date alone is shown). */
  from?: { date: string; time?: string };
  /** The appointment (medical) or session (service) id — «Enviar por SMS» needs it; absent on a
   * moved item (not offered there). */
  id?: string;
}

export interface BookingResult {
  mode: "booked" | "moved" | "upcoming";
  /** `id` lets the printed sheet add the patient's other appointments on the same days. `phone` is
   * the one on file — «Enviar por SMS» prefills it, staff can still override before sending. */
  patient: { id?: string; name: string; record?: string | null; phone?: string | null };
  center: { id?: string; name: string; phone?: string | null; address?: string | null };
  items: BookingResultItem[];
  skipped: { date: string; reason: string }[];
  warnings: string[];
}

/**
 * Sorts by date+time, dedupes identical date+time+typeName, drops skipped dates that were also created,
 * and lists a repeated skipped date + reason or warning once (the dialog keys its rows on them).
 */
export function buildBookingResult(input: BookingResult): BookingResult {
  const seen = new Set<string>();
  const items = [...input.items]
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .filter((i) => {
      const key = `${i.date}|${i.time}|${i.typeName}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const created = new Set(items.map((i) => i.date));
  const skippedSeen = new Set<string>();
  const skipped = input.skipped.filter((s) => {
    const key = `${s.date}|${s.reason}`;
    if (created.has(s.date) || skippedSeen.has(key)) return false;
    skippedSeen.add(key);
    return true;
  });
  return { ...input, items, skipped, warnings: [...new Set(input.warnings)] };
}

/** "09:30:00" or "9:30" → "09:30": the dialog's rows dedupe and sort on it. */
export function resultTime(time: string): string {
  const [h = "0", m = "00"] = time.split(":");
  return `${h.padStart(2, "0")}:${m.slice(0, 2).padStart(2, "0")}`;
}

/** The patient as the result names them: display name, record and phone (none = null, never invented). */
export function resultPatient(
  p: {
    id?: string;
    firstName: string;
    lastName: string | null;
    displayName?: string | null;
    medicalRecordNumber?: string | null;
    /** The primary number (E.164) the patient read carries. */
    primaryPhone?: string | null;
  },
): BookingResult["patient"] {
  return { ...(p.id ? { id: p.id } : {}), name: patientName(p), record: p.medicalRecordNumber ?? null, phone: p.primaryPhone ?? null };
}

/** The booking center's printout header; a missing field is null (omitted), an unknown center blank. */
export function resultCenter(
  c: { id?: string; name: string; phone?: string | null; address?: string | null } | undefined,
): BookingResult["center"] {
  return { ...(c?.id ? { id: c.id } : {}), name: c?.name ?? "", phone: c?.phone ?? null, address: c?.address ?? null };
}

/**
 * Whose letterhead a reprint of the patient's appointments carries: the center most of those
 * appointments belong to (ties: the first one listed), not the center picked on the screen — a Caguas
 * patient's sheet printed from a Bayamón screen must still say Caguas and its phone. Falls back to the
 * screen's center when no appointment says where it is.
 */
export function printCenterId(
  appointments: ReadonlyArray<{ centerId?: string | null }>,
  fallback?: string | null,
): string | undefined {
  const count = new Map<string, number>();
  for (const a of appointments) if (a.centerId) count.set(a.centerId, (count.get(a.centerId) ?? 0) + 1);
  let best: string | undefined;
  for (const [id, n] of count) if (best === undefined || n > count.get(best)!) best = id;
  return best ?? fallback ?? undefined;
}

/** What a service booking (one session or a series) created, skipped and was warned about. */
export function serviceBookingResult(input: {
  patient: BookingResult["patient"];
  center: BookingResult["center"];
  serviceName: string;
  created: { date: string; time: string; id?: string }[];
  skipped: BookingResult["skipped"];
  warnings: string[];
}): BookingResult {
  return buildBookingResult({
    mode: "booked",
    patient: input.patient,
    center: input.center,
    items: input.created.map((c) => ({
      date: c.date.slice(0, 10),
      time: resultTime(c.time),
      typeName: input.serviceName,
      kind: "service",
      id: c.id,
    })),
    skipped: input.skipped,
    warnings: input.warnings,
  });
}

export interface UpcomingAppointmentForPrint {
  date: string;
  time: string | null;
  kind: "medical" | "service";
  typeName: string;
  doctor?: string | null;
  id?: string;
}

/**
 * "Imprimir citas" (handoff reimprimir-citas-agendadas): reopens the SAME sheet and dialog a booking
 * shows, for the patient's own already-booked appointments — not a second printed format.
 */
export function upcomingBookingResult(input: {
  patient: BookingResult["patient"];
  center: BookingResult["center"];
  appointments: ReadonlyArray<UpcomingAppointmentForPrint>;
}): BookingResult {
  return buildBookingResult({
    mode: "upcoming",
    patient: input.patient,
    center: input.center,
    items: input.appointments.map((a) => ({
      date: a.date.slice(0, 10),
      time: resultTime(a.time ?? "00:00"),
      typeName: a.typeName,
      kind: a.kind,
      doctor: a.kind === "medical" ? (a.doctor ?? null) : undefined,
      id: a.id,
    })),
    skipped: [],
    warnings: [],
  });
}

/**
 * What a therapy train booking (one visit or a series of visits) created: one row per leg, at the time
 * the BE booked it (the day's entry time when a session carries none).
 */
export function trainBookingResult(input: {
  patient: BookingResult["patient"];
  center: BookingResult["center"];
  sessions: ReadonlyArray<{ serviceId: string; date: string; time: string | null; id?: string }>;
  serviceName: (id: string) => string;
  fallbackTime: (date: string) => string;
  warnings: string[];
}): BookingResult {
  return buildBookingResult({
    mode: "booked",
    patient: input.patient,
    center: input.center,
    items: input.sessions.map((s) => {
      const date = s.date.slice(0, 10);
      return {
        date,
        time: resultTime(s.time || input.fallbackTime(date)),
        typeName: input.serviceName(s.serviceId),
        kind: "service" as const,
        id: s.id,
      };
    }),
    skipped: [],
    warnings: input.warnings,
  });
}
