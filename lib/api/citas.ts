import type { CitaEditPayload } from "@/lib/agenda/cita-edit-payload";
import type { components, operations } from "./schema";
import { apiFetch, apiFetchPaged, apiFetchEnvelope, oneCenterPath } from "./client";
import type { Paginated } from "./types";
import { getCentrosDondePuedo } from "./centers";
import { readChoice, tenantOf, type CenterChoice } from "@/lib/clinic-read-scope";
import { readQuery } from "./read-query";

// Types generated from the BE Swagger (run `npm run gen:api` after BE changes).
//
// `patient`/`doctorName` are hand-added: GET /appointments embeds them on every row (verified
// live against prod, 09-oct-2026 — 100/100 rows carried patient.name), but the BE's Swagger
// doesn't document /appointments' response shape yet, so gen:api never picks them up. Drop this
// intersection once the Swagger gap closes and CitaEntity declares them itself. `clinicName` likewise:
// the BE puts it on every row it reads (clinic-read-scope).
export type Cita = components["schemas"]["CitaEntity"] & {
  patient?: { id: string; name: string; medicalRecordNumber?: string | null } | null;
  doctorName?: string | null;
  clinicName?: string | null;
};
// `confirmed` (cmr-be piece 4a, hand-off appointment-lifecycle-switch-fe.md §4) is typed by hand until
// `gen:api` runs against a backend with 4a: true = born confirmed, needs `appointments.confirm` in the
// center the row is created in (403 otherwise). It replaces sending `status: "confirmada"`.
export type CreateCitaPayload = components["schemas"]["CreateCitaDto"] & { confirmed?: boolean };
export type TipoCita = components["schemas"]["TipoCitaEntity"];
type ListQuery = NonNullable<operations["CitasController_list[2]_v2"]["parameters"]["query"]>;
export type StageBookingStatus = NonNullable<ListQuery["bookingStatus"]>[number];
export type StageCareStatus = NonNullable<ListQuery["careStatus"]>[number];
export type CanalCita = Cita["channel"];

// A board status row (board_statuses / the 6b definition's statuses). GET /appointments/statuses is gone
// with the board catalogue (piece 6b): screens read the board definition by stage group instead. Written
// by hand: the 6b backend no longer has the entity, and the definition endpoint is typed `object` in the
// OpenAPI; the 6b rows (cmr-be board-flow.ts `boardStatuses`) carry these same fields.
export interface EstadoCitaCatalogo {
  id: string;
  clinicId: string | null;
  boardSlug: string;
  slug: string;
  labelKey: string;
  sortOrder: number;
  color: string;
  isInitial: boolean;
  isTerminal: boolean;
  visibleInCareBoard: boolean;
  active: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

// Overlap conflict + warning shapes (POST /appointments/validate and meta.advertencias).
// `advertencias`/`conflictos`/`ok` NO están en el mapa api-ingles → el BE los sirve tal cual (español).
export interface CitaConflicto {
  appointmentId: string;
  patientId: string;
  time: string;
  endTime: string;
}
export interface ValidarCitaResult {
  ok: boolean;
  advertencias: Array<{ code: string; labelKey?: string }>;
  conflictos: CitaConflicto[];
}

export interface ListCitasParams {
  page?: number;
  limit?: number;
  date?: string; // YYYY-MM-DD (single day)
  from?: string;
  to?: string;
  doctorId?: string;
  patientId?: string;
  /** Booking stage(s). Replaces the deprecated old `status` filter, which readers no longer send. */
  bookingStatus?: StageBookingStatus[];
  /** Care stage(s) once the patient arrived. */
  careStatus?: StageCareStatus[];
  channel?: CanalCita;
  centerIds?: string[]; // the centers to read; each needs citas.read THERE
}

// `path` with the read's clinics, and the X-Tenant-ID that goes with them (a clinic of the read). The
// query string (`readQuery`) holds the filters only; the clinics go as `centerIds` through
// `oneCenterPath` (lib/clinic-read-scope.ts `readChoice`): explicit `centerIds`, else the screen's picked
// center (`centroId`), else the top bar's clinic (nothing on «Ambos»). Never by X-Tenant-ID alone: the BE
// reads every clinic in scope when none is named. docs/specs/selector-de-centros-arriba.md.
async function scopedRead(path: string, centroId?: string, centerIds?: string[]): Promise<[string, string | undefined]> {
  const choice: CenterChoice = readChoice(centroId, centerIds);
  return [await oneCenterPath(path, choice), tenantOf(choice)];
}

// `centroId` (optional): the center picked on the screen, without moving the session's. Neither it nor
// `centerIds`: the top bar's clinic (every readable one on «Ambos»).
export async function listCitas(
  params: ListCitasParams = {},
  centroId?: string,
): Promise<Paginated<Cita>> {
  const { page = 1, limit = 100, centerIds, ...filters } = params;
  const sp = readQuery({ page, limit, ...filters });
  // X-Tenant-ID = a clinic of the read, so the guard checks one where the permission is held.
  const [path, tenant] = await scopedRead(`/appointments?${sp.toString()}`, centroId, centerIds);
  return apiFetchPaged<Cita>(path, {}, tenant);
}

// Centers where the person can read appointments. Empty = not known (the read falls back to the
// BE's default).
export async function citasReadableCenterIds(): Promise<string[]> {
  const centros = await getCentrosDondePuedo("citas.read").catch(() => []);
  return centros.map((c) => c.id);
}

// A patient's or a doctor's appointments in every center the person can read, each row with its
// clinic. Once the BE reads every center by default this is plain `listCitas(params)`.
export async function listCitasEveryCenter(params: Omit<ListCitasParams, "centerIds"> = {}): Promise<Paginated<Cita>> {
  const centerIds = await citasReadableCenterIds();
  return listCitas({ ...params, centerIds });
}

// Fetch ALL citas for a range across pages (BE caps limit at 100). Used by the
// month calendar, where a busy month can exceed one page.
export async function listCitasRango(params: {
  from: string;
  to: string;
  doctorId?: string;
  patientId?: string; // one patient's appointments in the range (Citas patient dialog)
  centroId?: string; // the center picked on the screen
  centerIds?: string[];
}): Promise<Cita[]> {
  const { centroId, ...filters } = params;
  const acc: Cita[] = [];
  let page = 1;
  for (;;) {
    const { items, pagination } = await listCitas({ ...filters, page, limit: 100 }, centroId);
    acc.push(...items);
    if (items.length === 0 || acc.length >= pagination.total) break;
    page++;
    if (page > 50) break; // safety
  }
  return acc;
}

// Una fila por (fecha × tipo de cita) con el total — nombre/color del tipo salen del catálogo
// (`getTiposCita`), no de aquí. El Swagger del BE no documenta la forma de la respuesta todavía
// (`Record<string, never>[]`), de ahí el tipo a mano; campos confirmados con BE (PR #440, 16-oct-2026).
export interface ConteoPorDia {
  date: string;
  appointmentTypeId: string | null;
  total: number;
}

// Month calendar (BE PR #440): un número por (día × tipo) en vez de traer CADA cita para contarla a
// mano — reemplaza `listCitasRango` en la vista mes. Mismos filtros que la lista.
export async function countByDay(params: {
  from: string;
  to: string;
  doctorId?: string;
  channel?: CanalCita;
  centroId?: string;
  centerIds?: string[];
}): Promise<ConteoPorDia[]> {
  const { centroId, centerIds, ...filters } = params;
  const sp = readQuery(filters);
  const [path, tenant] = await scopedRead(`/appointments/count-by-day?${sp.toString()}`, centroId, centerIds);
  return apiFetch<ConteoPorDia[]>(path, {}, tenant);
}

// An appointment left "en_consulta" from a previous day, never attended or closed — same rule as
// the frontdesk sessions "en terapia" banner (lib/api/frontdesk-eventos.ts), for appointments
// instead of service sessions. BE #616. `actorId`/`actorName` are the last "consulta" transition's
// staff member, already resolved by the BE; `actorId` is null on rows that predate actor recording.
export interface CitaEnConsultaSinCerrar {
  appointmentId: string;
  clinicId: string;
  date: string;
  time: string;
  patientId: string;
  patientName: string;
  medicalRecordNumber: string | null;
  actorId: string | null;
  actorName: string | null;
  at: string;
}

// `days`: 1–90, default 30. PREVIOUS days only (today excluded), PR timezone — same window the
// sessions banner uses via `inDaysPR(-30)`..`inDaysPR(-1)`.
export async function listCitasEnConsultaSinCerrar(params: {
  days?: number;
  centroId?: string;
  centerIds?: string[];
}): Promise<CitaEnConsultaSinCerrar[]> {
  const { centroId, centerIds, days } = params;
  const sp = readQuery(days ? { days } : {});
  const [path, tenant] = await scopedRead(
    `/appointments/at-consultation-without-close?${sp.toString()}`,
    centroId,
    centerIds,
  );
  return apiFetch<CitaEnConsultaSinCerrar[]>(path, {}, tenant);
}

// Found by id in every center the person can read; the row carries `clinicId`/`clinicName`.
export function getCita(id: string): Promise<Cita> {
  return apiFetch<Cita>(`/appointments/${id}`);
}

// Asignar la enfermera de VITALES de una cita (es el writeBinding `cita.enfermeraId` del modal de
// Notificar en Atención → campo real `vitalsNurseId`). `null` la limpia. PUT /appointments/:id.
// Verificado en prod: la fila del tablero refleja el nombre en `fd_enfermera` tras guardar.
export function asignarEnfermeraVitales(
  citaId: string,
  vitalsNurseId: string | null,
  centroId?: string,
): Promise<unknown> {
  return apiFetch(
    `/appointments/${citaId}`,
    { method: "PUT", body: JSON.stringify({ vitalsNurseId }) },
    centroId,
  );
}

// Writes are tenant-scoped: pass centroId to set X-Tenant-ID for this request.
export function createCita(
  payload: CreateCitaPayload,
  centroId?: string,
): Promise<Cita> {
  return apiFetch<Cita>(`/appointments`, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: centroId ? { "X-Tenant-ID": centroId } : undefined,
  });
}

// Dry-run overlap check before saving (POST /appointments/validate). Does NOT create.
export function validarCita(
  payload: {
    doctorId?: string;
    date: string;
    time: string;
    endTime: string;
    appointmentTypeId?: string;
    excluirCitaId?: string; // NO está en el mapa api-ingles: se manda tal cual
  },
  centroId?: string,
): Promise<ValidarCitaResult> {
  return apiFetch<ValidarCitaResult>(`/appointments/validate`, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: centroId ? { "X-Tenant-ID": centroId } : undefined,
  });
}

// Create returning the cita PLUS any non-fatal warnings the BE attached
// (meta.advertencias — e.g. an overlap created under the "advertir" policy).
export async function crearCitaAgenda(
  payload: CreateCitaPayload,
  centroId?: string,
): Promise<{ cita: Cita; advertencias: NonNullable<import("./types").ApiMeta["advertencias"]> }> {
  const env = await apiFetchEnvelope<Cita>(`/appointments`, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: centroId ? { "X-Tenant-ID": centroId } : undefined,
  });
  return { cita: env.data, advertencias: env.meta?.advertencias ?? [] };
}

// Whether the patient attended before (any center) and the visit type the next booking should use
// (GET /appointments/patients/:id/visit-kind; appointments.read).
export async function getVisitKind(
  patientId: string,
  centerId?: string,
): Promise<{ attendedBefore: boolean; nextVisitType: "nueva" | "seguimiento" }> {
  return apiFetch(`/appointments/patients/${encodeURIComponent(patientId)}/visit-kind`, {}, centerId);
}

// Update returning cita + warnings (same envelope contract as create). The body is NOT the create
// payload: UpdateCitaDto (whitelist + forbidNonWhitelisted) accepts only these keys, so build it with
// citaEditPayload (lib/agenda/cita-edit-payload.ts).
export async function actualizarCitaAgenda(
  id: string,
  payload: CitaEditPayload & { vitalsNurseId?: string; frontDeskStaffId?: string },
  centroId?: string,
): Promise<{ cita: Cita; advertencias: NonNullable<import("./types").ApiMeta["advertencias"]> }> {
  const env = await apiFetchEnvelope<Cita>(`/appointments/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
    headers: centroId ? { "X-Tenant-ID": centroId } : undefined,
  });
  return { cita: env.data, advertencias: env.meta?.advertencias ?? [] };
}

// ---- Lifecycle transitions (slice 2: scheduling flow) ----------------------
// State machine (verified): programada →confirm→ confirmada →present→ presente
// →consultation→ en_consulta. triage/attend need vitals (slice 3). no-show/cancel/
// reschedule available from the open states. All are tenant-scoped writes.

function transition<T = Cita>(
  id: string,
  action: string,
  body: Record<string, unknown> | undefined,
  centroId?: string,
): Promise<T> {
  return apiFetch<T>(`/appointments/${id}/${action}`, {
    method: "POST",
    body: body ? JSON.stringify(body) : undefined,
    headers: centroId ? { "X-Tenant-ID": centroId } : undefined,
  });
}

export const confirmarCita = (id: string, centroId?: string) =>
  transition(id, "confirm", undefined, centroId);
// Back from confirmed to booked (cmr-be 4a, `appointments.confirm`). Answers the bare appointment,
// unlike `confirm`, which answers `{ data, persistencia }`.
export const unconfirmCita = (id: string, centroId?: string) =>
  transition(id, "unconfirm", undefined, centroId);
export const presenteCita = (id: string, centroId?: string) =>
  transition(id, "present", undefined, centroId);
export const noShowCita = (id: string, centroId?: string) =>
  transition(id, "no-show", undefined, centroId);
export const cancelarCita = (id: string, motivo: string, centroId?: string) =>
  transition(id, "cancel", { reason: motivo }, centroId);
// Patient arrived (waiting/triage), paid and had vitals taken, then had to leave before being seen
// (handoff se-retiro-antes-de-la-consulta, cmr-be PR #732, 27-nov-2026): a DIFFERENT door than plain
// Cancel — vitals and the invoice stay untouched, and the next "Facturar consulta" returns that same
// paid invoice as a balance instead of a fresh draft. Body key is `motivo`, not `reason`: the BE's own
// contract here, verified against a real Caguas case (récord 16186).
export const seRetiroDeCita = (id: string, motivo: string, centroId?: string) =>
  transition(id, "left", { motivo }, centroId);
// Reschedule / move. `centerId` in the BODY = destination center (omit = keep).
// Cross-center MEDICA SEGUIMIENTO: send the destination `doctorId`. The actor is the
// login (the BE takes it from the session; `actorId` is no longer sent, 6b). `tenant`
// scopes the request (source center). The history shows the move with antes/después.
export type ReagendarCitaPayload = {
  date: string;
  time?: string;
  reason: string;
  centerId?: string; // destination center (omit → keep current)
  doctorId?: string;
  appointmentTypeId?: string; // type of the NEW appointment (omit → the original's)
};

export function reagendarCita(
  id: string,
  payload: ReagendarCitaPayload,
  tenant?: string,
): Promise<Cita> {
  return apiFetch<Cita>(
    `/appointments/${id}/reschedule`,
    { method: "POST", body: JSON.stringify(payload) },
    tenant,
  );
}

// Same endpoint, PLUS any non-fatal warnings (meta.advertencias — e.g. the appointment auto-moved off
// a Sunday or closing holiday, handoff-citas-domingos-y-feriados). Same contract as crearCitaAgenda.
export async function reagendarCitaAgenda(
  id: string,
  payload: ReagendarCitaPayload,
  tenant?: string,
): Promise<{ cita: Cita; advertencias: NonNullable<import("./types").ApiMeta["advertencias"]> }> {
  const env = await apiFetchEnvelope<Cita>(
    `/appointments/${id}/reschedule`,
    { method: "POST", body: JSON.stringify(payload) },
    tenant,
  );
  return { cita: env.data, advertencias: env.meta?.advertencias ?? [] };
}

// Appointment audit trail (GET /appointments/:id/history). The reschedule event
// carries payload.antes / payload.despues (fecha, hora, centroId, medicoId).
// `actorNombre` NO está en el mapa api-ingles → el BE lo sirve tal cual (español).
// `payload` es una bolsa OPACA: sus claves internas NO se traducen.
export interface CitaEvento {
  id: string;
  appointmentId: string;
  type: string; // "reprogramada" | "campo_editado" | "creada" | ...
  actorId: string | null;
  actorNombre?: string | null; // resolved by BE (actorId → personal); no está en el mapa
  reason: string | null;
  payload: {
    antes?: Record<string, unknown>;
    despues?: Record<string, unknown>;
    columna?: string; // campo_editado (antes/despues son valores simples)
  } | null;
  isRetroactive: boolean;
  createdAt: string;
  // From 6b, stage moves come from status_changes (same shape) and add these (absent on older events).
  source?: "status_changes";
  action?: string;
  channel?: string;
  occurredAt?: string;
  changes?: { level: string; fromStatus: string | null; toStatus: string | null }[];
}

export function getHistorial(id: string, centroId?: string): Promise<CitaEvento[]> {
  return apiFetch<CitaEvento[]>(`/appointments/${id}/history`, {}, centroId);
}

// Recent visits for a patient (most recent first), tenant-scoped. Used by the
// "Nueva cita" modal to show clinical context. Returns the unwrapped array.
export function getVisitasRecientes(
  pacienteId: string,
  centroId?: string,
): Promise<Cita[]> {
  return apiFetch<Cita[]>(`/appointments?patientId=${pacienteId}&limit=6`, {}, centroId);
}

// Appointment type catalog (medica / seguimiento / control, each requiresDoctor).
export async function getTiposCita(): Promise<TipoCita[]> {
  const res = (await apiFetch(`/appointments/types`)) as unknown;
  if (Array.isArray(res)) return res as TipoCita[];
  const items = (res as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as TipoCita[]) : [];
}

// Admin CRUD of the appointment-type catalog (config). `all` includes inactive types. Bodies go in
// English; the v2 layer maps them onto the BE DTO. `isMedicalConsultation` decides which types count
// in the call center's «consultas agendadas» (cmr-be #925).
export async function listAppointmentTypes(all = true): Promise<TipoCita[]> {
  const res = (await apiFetch(`/appointments/types${all ? "?all=true" : ""}`)) as unknown;
  if (Array.isArray(res)) return res as TipoCita[];
  const items = (res as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as TipoCita[]) : [];
}
export type AppointmentTypeBody = {
  slug?: string;
  name: string;
  requiresDoctor: boolean;
  isMedicalConsultation: boolean;
  color: string;
  durationMinutes: number;
  code: string | null;
  active?: boolean;
};
export function createAppointmentType(body: AppointmentTypeBody): Promise<TipoCita> {
  return apiFetch<TipoCita>(`/appointments/types`, { method: "POST", body: JSON.stringify(body) });
}
export function updateAppointmentType(id: string, body: Partial<AppointmentTypeBody>): Promise<TipoCita> {
  return apiFetch<TipoCita>(`/appointments/types/${id}`, { method: "PUT", body: JSON.stringify(body) });
}

// Cupos libres de UN tipo de cita en UN día (BE 2-oct, available-slots). Devuelve las franjas con huecos
// libres/capacidad y la duración del tipo (para derivar la hora de fin). NO bloqueante: las llenas llegan
// con free:0 y cappedBy:"cupo". Reusa CuposService (precedencia fecha>diaSemana>default, centro>global).
// Handoff citas-hora-por-cupo-handoff-be.
export interface SlotLibre {
  time: string;
  capacity: number;
  free: number;
  cappedBy: string | null;
}
export interface CuposLibres {
  date: string;
  appointmentTypeId: string;
  durationMinutes: number | null;
  // El BE oscila el nombre del array entre `slots` y `franjas` (el glosario global de /api/v2 lo movió otra
  // vez el 2-oct). Ambos opcionales; el FE lee el que venga (`slots ?? franjas`) para no romperse en el vaivén.
  slots?: SlotLibre[];
  franjas?: SlotLibre[];
  // Festivo bloqueante ese día (BE handoff booking-availability-fixes §D, 2026-11-10): `slots`/`franjas`
  // ya viene vacío, esto es solo para EXPLICAR el vacío en vez de mostrar "sin horas" a secas. Festivo
  // informativo (no bloqueante): `closedByHoliday` es false y `holidays` igual trae el nombre.
  closedByHoliday?: boolean;
  holidays?: Array<{ date: string; name: string; blocksSchedule: boolean }>;
}
export function getCuposLibres(
  date: string,
  appointmentTypeId: string,
  centroId?: string,
): Promise<CuposLibres> {
  const sp = new URLSearchParams({ date, appointmentTypeId });
  return apiFetch<CuposLibres>(`/appointments/available-slots?${sp.toString()}`, {}, centroId);
}
