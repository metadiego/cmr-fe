import { apiFetch, apiFetchEnvelope } from "./client";
import type { SheetCheck } from "@/lib/agenda/sheet";
import type { ConWarnings, Sesion } from "./frontdesk";
import type { ApiWarning } from "./types";
import type { ConfigurationRow } from "@/lib/resources/line-staff-warning";
import { toServiceResourceLineBody } from "@/lib/resources/service-line-body";

// Agenda de terapias por RECURSOS (cuarto/silla/persona), no por servicio. El cuello es el recurso:
// APEX ocupa un room de láser; las sillas de suero admiten varias terapias a la vez. Contrato:
// cmr-be/docs/specs/HANDOFF-FE-agenda-de-terapias.md. Nada quemado: todo por API.

// `simultaneous` = varias terapias a la vez (silla de suero, ocupa lo que dure la más larga).
// `sequential` = del mismo paciente se SUMAN, una tras otra (room de NPT).
export type ResourceConcurrency = "simultaneous" | "sequential";
// `staff` = a pool of people of one function (nursing), not a place: its `capacity` does not limit, the
// ceiling is how many people of its `staffFunction` are on shift (BE PR #518). `machine` ya existía en el BE.
export type ResourceKind = "room" | "chair" | "person" | "machine" | "staff" | string;

export interface Resource {
  id: string;
  slug: string;
  name: string;
  labelKey?: string | null; // se dice igual (CAMPOS_IGUALES)
  capacity: number; // cuántos pacientes a la vez
  kind: ResourceKind;
  concurrency: ResourceConcurrency;
  maxMinutesPerPatient: number | null; // tope por paciente (90 en las sillas)
  // EDITABLE task function of whoever attends the resource (`technician` | `nurse` | `doctor`); null = it
  // needs no person (cmr-be PR 4 renamed the free `staffRole` word). Usually empty on purpose: the
  // function goes on each service's line (see `effectiveStaffFunction`).
  staffFunction: string | null;
  // The function ALREADY RESOLVED by the BE (PR #368): paint the "Staff" column with THIS one. A resource
  // shared by several functions (the NPT/GLP-1/NEUROCATCH room) carries `null` ON PURPOSE.
  effectiveStaffFunction: string | null;
  staffId: string | null; // cuando el recurso ES una persona (la doctora de EMPOWER)
  blocksStaffAgenda: boolean; // si ocupa la agenda de consultas de esa persona
  // Peso en el tren de terapias (BE PR #517): a más alto, antes va. Los recursos escasos (rooms de
  // láser, sillas de suero, la doctora de EMPOWER) anclan el tren. Default 0.
  trainWeight: number;
  active: boolean;
  // Servicios que consumen este recurso, con SUS minutos reales (PR cmr-be #371) — sin esto había
  // que entrar a "Consumption per service" uno por uno para ver cuánto dura cada terapia aquí.
  // NUNCA un solo número: un recurso compartido tiene duraciones distintas por servicio
  // (laser_rooms: láser 10·área, APEX 60·sesión) y promediar sería inventar un dato falso.
  services: Array<{ serviceId: string; slug: string; name: string; minutes: number; per: string }>;
}

// Payload de alta/edición (id/active los maneja el server; DELETE desactiva). `effectiveStaffFunction` y
// `services` son SOLO LECTURA (los calcula el BE) — nunca se mandan de vuelta.
export type ResourcePayload = Omit<Resource, "id" | "active" | "effectiveStaffFunction" | "services"> & { active?: boolean };

function asArray<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  const items = (res as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

// --- CRUD de recursos (permiso resources.read / resources.config) ---
export async function listResources(centroId?: string): Promise<Resource[]> {
  return asArray<Resource>(await apiFetch(`/resources`, {}, centroId));
}
export function createResource(payload: ResourcePayload, centroId?: string): Promise<Resource> {
  return apiFetch<Resource>(`/resources`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}
export function updateResource(id: string, payload: Partial<ResourcePayload>, centroId?: string): Promise<Resource> {
  return apiFetch<Resource>(`/resources/${id}`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}
// OJO: DESACTIVA, no borra (regla del dueño). La UI dice «Desactivar», nunca «Eliminar».
export function deactivateResource(id: string, centroId?: string): Promise<void> {
  return apiFetch<void>(`/resources/${id}`, { method: "DELETE" }, centroId);
}

// --- Lo que consume un servicio (GET/PUT reemplaza la lista entera) ---
// `per`: "session" (fijo) o "area" (multiplica por las áreas del paciente).
// `blocking: false` = ocupa su puesto pero NO al paciente (el Transcraneal es un casco durante el suero).
export interface ServiceResourceLine {
  resourceId: string;
  minutes: number;
  per: "session" | "area";
  blocking: boolean;
  // The FUNCTION goes on the THERAPY, not the resource: the same room takes a technician (NPT) or a nurse
  // (GLP-1). Task-function slug; null = the resource's `staffFunction` (none there = needs no person).
  staffFunction?: string | null;
  // Cuántos pacientes lleva a la vez esa persona: 1 = uno-a-uno (láser); 6 = las cámaras. Vacío/null = 1.
  patientsPerStaff?: number | null;
}
export async function getServiceResources(serviceId: string, centroId?: string): Promise<ServiceResourceLine[]> {
  const r = await apiFetch<{ resources?: ServiceResourceLine[] } | ServiceResourceLine[]>(
    `/resources/services/${serviceId}`,
    {},
    centroId,
  );
  return Array.isArray(r) ? r : (r?.resources ?? []);
}
// The configuration board (GET /resources/configuration): every active service of the center with its lines,
// each line with `staffWarning` (cmr-be PR 3, handoff capacity-reads-functions §1.2). The consumption editor
// reads it only for the warnings; the lines it edits still come from GET /resources/services/:id.
export async function getResourcesConfiguration(centroId?: string): Promise<ConfigurationRow[]> {
  return asArray<ConfigurationRow>(await apiFetch(`/resources/configuration`, {}, centroId));
}
export function setServiceResources(serviceId: string, resources: ServiceResourceLine[], centroId?: string): Promise<unknown> {
  return apiFetch(
    `/resources/services/${serviceId}`,
    { method: "PUT", body: JSON.stringify({ resources: resources.map(toServiceResourceLineBody) }) },
    centroId,
  );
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
  // Con un servicio de varias líneas (BE PR #518), el recurso de la línea que bloquea.
  resourceId?: string | null;
}
export interface Availability {
  configured: boolean; // false = el servicio no tiene recurso declarado → se cita como hoy, sin huecos
  minutes: number; // ya calculado con las áreas
  resource?: { slug: string; capacity: number; concurrency: ResourceConcurrency } | null;
  slots: AvailabilitySlot[];
  // The call-center sheet (BE #521): null = not read (reservation off / no section); ok:false = it did
  // not answer. Full hours already come as fits:false + reasonKey therapies.sheetFull.
  sheet?: SheetCheck;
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

// --- El día completo del paciente (calcula y valida; NO agenda; agendar sigue por frontdesk) ---
export interface PatientDayStaffBlock {
  staffId: string;
  date: string;
  from: string;
  to: string;
  resourceSlug: string;
}
export interface PatientDayResult {
  ok: boolean;
  reasonKey?: string | null; // cuando el día no cabe
  porRecurso: { resourceId: string; minutes: number; servicios: string[] }[];
  minutosDelPaciente: number; // tiempo REAL en la clínica (no la suma de recursos; el casco no suma)
  sinRecurso: string[]; // servicios pedidos que nadie configuró
  staffBlocks: PatientDayStaffBlock[]; // agendar EMPOWER bloquea la agenda de la doctora
}
export function planPatientDay(
  body: { serviceIds: string[]; date: string; time: string },
  centroId?: string,
): Promise<PatientDayResult> {
  return apiFetch<PatientDayResult>(`/resources/patient-day`, { method: "POST", body: JSON.stringify(body) }, centroId);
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
  resourceId: string | null;
  resourceSlug: string | null;
  blocking: boolean;
  trainWeight: number;
}
export interface TrainSlot {
  time: string;
  fits: boolean;
  reasonKey?: string | null;
  // BE #547: todos los motivos de esa hora (ver AvailabilitySlot.reasonKeys) + si se puede elegir.
  reasonKeys?: string[];
  selectable?: boolean;
  serviceId?: string | null; // qué terapia bloquea cuando no cabe
  resourceId?: string | null; // con varias líneas (BE PR #518), qué recurso de esa terapia bloquea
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
  sheet?: SheetCheck; // same as Availability.sheet (BE #521)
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

// --- Panorama del día por RECURSO × hora (GET /resources/day-occupancy) ---
// Un corte de TODOS los recursos del centro y sus tramos, sin pedir servicio: la «agenda del recurso» (rooms
// de láser, sillas de suero…) con puestos usados/libres por hora. Contrato verificado en prod 26-sep.
// `cappedBy`: `stations` (no quedan puestos → otra hora) | `staff` (no hay quien lo dé → poner a alguien) |
// null (queda hueco). `summary` = puestos-hora usados/disponibles y su % (el cuello de botella, ya calculado).
export interface OccupancyCell {
  time: string; // "HH:mm"
  used: number;
  // null = sin techo: un recurso `staff` (BE PR #518) sin turnos cargados para ese cargo — el motor
  // tampoco lo cierra (regla 5). Pintar «—», sin barra.
  free: number | null;
  cappedBy: "stations" | "staff" | null;
  // Solo en una sala de VARIOS cargos (npt_room: técnico y enfermera, BE PR #519): la respuesta de
  // cada cargo por separado. `free` de la celda ya es el mejor de ellos; esto es para el detalle.
  byRole?: Array<{ role: string; free: number; cappedBy: "stations" | "staff" | null }>;
}
export interface ResourceDayOccupancy {
  id: string;
  slug: string;
  name: string;
  labelKey: string;
  capacity: number;
  staffFunction: string | null;
  staffOnShift: number | null; // gente de turno de ese cargo; null = sin techo humano (manda el puesto)
  cells: OccupancyCell[];
  // `available`/`pct` null junto con `free: null` de las celdas: mismo motivo, sin techo humano.
  summary: { used: number; available: number | null; pct: number | null };
}
export interface DayOccupancy {
  date: string;
  slots: string[]; // "07:00"…"17:00" — las genera el BE, NO inventarlas
  // BE #547: solo con `showOffStepStarts`, las franjas de `slots` que están fuera del paso de inicio
  // del servicio (p. ej. las :30 con `start_step_minutes:60`) — pintarlas atenuadas, no ocultarlas:
  // ya están en `slots`. Sin el parámetro, siempre `[]` (comportamiento de hoy, solo horas en punto).
  notAStartTimes?: string[];
  resources: ResourceDayOccupancy[];
}
export function getDayOccupancy(
  date: string,
  centroId?: string,
  centerIds?: string[],
  showOffStepStarts?: boolean,
): Promise<DayOccupancy> {
  const sp = new URLSearchParams({ date });
  for (const c of centerIds ?? []) sp.append("centerIds", c);
  if (showOffStepStarts) sp.set("showOffStepStarts", "true");
  return apiFetch<DayOccupancy>(`/resources/day-occupancy?${sp.toString()}`, {}, centroId);
}
