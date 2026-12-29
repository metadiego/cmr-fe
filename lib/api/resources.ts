import { apiFetch, apiFetchEnvelope } from "./client";
import type { ConWarnings, Sesion } from "./frontdesk";
import type { ApiWarning } from "./types";

// The therapy agenda: availability of one therapy on a day, the patient's train of therapies and its
// series. Since cmr-be Plan 4 Part 2 there is one engine, the recipe engine: a therapy takes a spot in its
// recipe's spot pool (GET /resources/spot-pools, GET /resources/recipes in ./availability-model). The old
// resources list, per-service consumption lines, patient-day planner and day occupancy are gone.

/** A spot pool as the engine answers it: the rooms/chairs a therapy takes one of. */
export interface JudgePool {
  id: string;
  name: string;
  spots: number;
}

/**
 * cmr-be #919: what the engine cannot check for this service (who attends never decided, a need nobody
 * holds). A soft notice, never a block.
 */
export interface EngineWarning {
  warning: "whoAttendsNotDecided" | "needNotCheckable";
  functions?: string[];
}

// --- Huecos de un servicio en un día (para la pantalla de programar) ---
// `reasonKey` es clave i18n: therapies.full | therapies.noStaff | therapies.overMaxPerPatient.
export interface AvailabilitySlot {
  time: string; // "HH:mm" — las genera el BE (7:00–17:00 cada 30m); NO inventarlas en el FE
  fits: boolean;
  freeStations?: number;
  reasonKey?: string | null;
  // BE #547 (avisar, nunca bloquear): TODOS los motivos de una hora que no cabe (antes solo el primero
  // en `reasonKey`). `selectable` ya decide si se puede elegir — el centro configura qué regla bloquea
  // (GET/PUT /agenda/rules/:centerId); el FE no vuelve a calcularlo (ver lib/agenda/slot-pick.ts).
  reasonKeys?: string[];
  selectable?: boolean;
  // The spot pool that blocks (its id; name it from GET /resources/spot-pools).
  resourceId?: string | null;
}
export interface Availability {
  configured: boolean; // false = the therapy has no recipe → booked as before, with no slots
  minutes: number; // already counted with the areas
  // The recipe's spot pool; null = no pool. Absent from a BE before Plan 4 Part 2 (it sent `resource`).
  pool?: JudgePool | null;
  slots: AvailabilitySlot[];
  // The center's closing that day and the service's minutes between starts (null = every 5). Absent from a
  // BE before be#997.
  closesAt?: string | null;
  startStepMinutes?: number | null;
  // Only when there is one: what the engine cannot check for this service. A soft notice.
  engineWarnings?: EngineWarning[];
}
export function getAvailability(
  params: { date: string; serviceId: string; areas?: number; patientId?: string },
  centroId?: string,
  centerIds?: string[],
): Promise<Availability> {
  const sp = new URLSearchParams({ date: params.date, serviceId: params.serviceId });
  if (params.areas != null) sp.set("areas", String(params.areas));
  if (params.patientId) sp.set("patientId", params.patientId);
  for (const c of centerIds ?? []) sp.append("centerIds", c);
  return apiFetch<Availability>(`/resources/availability?${sp.toString()}`, {}, centroId);
}

// --- Preferencia del planificador de series (docs/specs/reversas-de-la-serie-solo-hacia-adelante) ---
export interface RecurringBookingConfig {
  preferForwardTime: boolean;
  // Cuánto se puede mover una hora dentro del mismo día antes de saltarlo (BE PR #520, tren en
  // serie). null = sin límite.
  maxShiftMinutes: number | null;
}
export function getRecurringBookingConfig(centroId?: string): Promise<RecurringBookingConfig> {
  return apiFetch<RecurringBookingConfig>(`/resources/recurring-booking-config`, {}, centroId);
}
// El PUT acepta cada campo por separado — un patch parcial, no hace falta mandar el objeto entero.
export function setRecurringBookingConfig(
  patch: Partial<RecurringBookingConfig>,
  centroId?: string,
): Promise<RecurringBookingConfig> {
  return apiFetch<RecurringBookingConfig>(
    `/resources/recurring-booking-config`,
    { method: "PUT", body: JSON.stringify(patch) },
    centroId,
  );
}

// What booking the train blocks in a person's own agenda (EMPOWER blocks the doctor's agenda).
export interface PatientDayStaffBlock {
  staffId: string;
  date: string;
  from: string;
  to: string;
  resourceSlug: string;
}

// --- El tren de terapias: varias terapias desde UNA hora de entrada (BE PR #517) ---
// `start` = hora exacta del tramo (para enseñar); `slot` = franja de 30' en la que se agenda de verdad.
export interface TrainLegPlan {
  serviceId: string;
  start: string;
  slot: string;
  minutes: number;
  parallel: boolean;
  configured: boolean;
}
export interface TrainLegInfo {
  serviceId: string;
  configured: boolean;
  minutes: number;
  areas: number;
  // True when its minutes count per area. Absent from a BE before Plan 4 Part 2.
  perArea?: boolean;
  // The recipe's spot pool; null = no recipe or no pool. Absent from a BE before Plan 4 Part 2 (it sent
  // resourceId/resourceSlug/blocking/trainWeight, which nothing here reads).
  pool?: JudgePool | null;
}
export interface TrainSlot {
  time: string;
  fits: boolean;
  reasonKey?: string | null;
  // BE #547: todos los motivos de esa hora (ver AvailabilitySlot.reasonKeys) + si se puede elegir.
  reasonKeys?: string[];
  selectable?: boolean;
  serviceId?: string | null; // qué terapia bloquea cuando no cabe
  resourceId?: string | null; // the spot pool of that therapy that blocks
  endsAt: string;
  legs: TrainLegPlan[];
  staffBlocks: PatientDayStaffBlock[];
}
export interface PatientTrain {
  date: string;
  order: "weight" | "asked";
  legs: TrainLegInfo[];
  unconfiguredServiceIds: string[];
  patientMinutes: number;
  slots: TrainSlot[];
  // The center's closing that day and the minutes between entry times (null = every 5). Absent from a BE
  // before be#997.
  closesAt?: string | null;
  startStepMinutes?: number | null;
}
export function planPatientTrain(
  body: {
    date: string;
    serviceIds: string[];
    areas?: Record<string, number>;
    patientId?: string;
    keepOrder?: boolean;
  },
  centroId?: string,
): Promise<PatientTrain> {
  return apiFetch<PatientTrain>(`/resources/patient-train`, { method: "POST", body: JSON.stringify(body) }, centroId);
}

// Agenda TODO el tren de una vez, todo o nada (POST /frontdesk/sessions/book-train). `time` = la hora
// de entrada elegida en `planPatientTrain`; el BE agenda cada tramo en su `slot`, nunca el FE.
export type BookTrainResult = { sessions: Sesion[]; train: TrainSlot };
// BE #547: además de `meta.warnings` (cupo), una reserva que rompe una regla que SOLO avisa (fuera de
// paso, pasa del cierre…) trae `meta.advertencias` (BOOKING_RULE_BROKEN / THERAPY_TRAIN_OVERBOOKED).
// La reserva YA se hizo: mostrar con mostrarAvisos, nunca como error.
export function bookTrain(
  // `confirmed` (cmr-be 4a): every leg is born confirmed; needs `appointments.confirm` in the center.
  payload: { patientId: string; date: string; time: string; serviceIds: string[]; areas?: Record<string, number>; keepOrder?: boolean; confirmed?: boolean },
  centroId?: string,
): Promise<ConWarnings<BookTrainResult> & { advertencias: ApiWarning[] }> {
  return apiFetchEnvelope<BookTrainResult>(
    `/frontdesk/sessions/book-train`,
    { method: "POST", body: JSON.stringify(payload), headers: centroId ? { "X-Tenant-ID": centroId } : undefined },
  ).then((env) => ({
    data: env.data ?? { sessions: [], train: { time: payload.time, fits: false, endsAt: "", legs: [], staffBlocks: [] } },
    warnings: env.meta.warnings ?? [],
    advertencias: env.meta.advertencias ?? [],
  }));
}

// --- La serie del tren: varios días de un tirón, el BE calcula todo (BE PR #520) ---
export type TrainSeriesCountSource = "request" | "availability";
export interface TrainSeriesDay {
  date: string;
  status: "planned" | "skipped";
  time?: string; // solo si planned
  requestedTime: string;
  adjusted?: boolean;
  // BE #533: a day with no room is still planned at the preferred time, flagged, with its reasonKey.
  overbooked?: boolean;
  // BE #547: un aviso THERAPY_TRAIN_OVERBOOKED por REGLA ese día, cada uno con su reasonKey — aquí van
  // todos juntos (antes solo el primero en `reasonKey`).
  reasonKeys?: string[];
  shiftMinutes?: number;
  serviceIds: string[];
  endsAt?: string;
  legs?: TrainLegPlan[];
  staffBlocks?: PatientDayStaffBlock[];
  reasonKey?: string | null; // solo si skipped
  serviceId?: string | null; // qué terapia bloqueó ese día
}
export type TrainSeriesStoppedBy = "countsMet" | "days" | "bookingLimit" | "until" | "tooManySkipped" | "horizon";
export interface TrainSeriesPlan {
  startDate: string;
  preferredTime: string;
  weekdays: number[];
  preferForwardTime: boolean;
  maxShiftMinutes: number | null;
  counts: Record<string, number>;
  countsSource: Record<string, TrainSeriesCountSource>;
  days: TrainSeriesDay[];
  unmet: Record<string, number>;
  stoppedBy: TrainSeriesStoppedBy;
}
export function planTrainSeries(
  body: {
    patientId: string;
    serviceIds: string[];
    areas?: Record<string, number>;
    sessions?: Record<string, number>;
    preferredTime: string;
    weekdays: number[];
    startDate: string;
    days?: number;
    until?: string;
    keepOrder?: boolean;
  },
  centroId?: string,
): Promise<TrainSeriesPlan> {
  return apiFetch<TrainSeriesPlan>(`/resources/train-series`, { method: "POST", body: JSON.stringify(body) }, centroId);
}

export type BookTrainSeriesResult = { days: Array<{ date: string; time: string; sessions: Sesion[] }>; booked: number };
// Mismo aviso no bloqueante que bookTrain — ver su comentario.
export function bookTrainSeries(
  body: {
    patientId: string;
    areas?: Record<string, number>;
    keepOrder?: boolean;
    days: Array<{ date: string; time: string; serviceIds: string[] }>;
  },
  centroId?: string,
): Promise<ConWarnings<BookTrainSeriesResult> & { advertencias: ApiWarning[] }> {
  return apiFetchEnvelope<BookTrainSeriesResult>(
    `/frontdesk/sessions/book-train-series`,
    { method: "POST", body: JSON.stringify(body), headers: centroId ? { "X-Tenant-ID": centroId } : undefined },
  ).then((env) => ({
    data: env.data ?? { days: [], booked: 0 },
    warnings: env.meta.warnings ?? [],
    advertencias: env.meta.advertencias ?? [],
  }));
}
