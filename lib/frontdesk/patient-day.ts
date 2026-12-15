// The patient desk turns the frontdesk around: instead of one tab per therapy with its patients, ONE list
// of the day's patients (service sessions and consultations together), each with everything they have
// today. This module does the grouping — pure, so it is tested.

import { coincide as matches } from "./search.ts"
import {
  BEFORE_ARRIVAL,
  CANCELLED,
  CLOSED,
  IN_CARE,
  NEVER_SEEN,
  SHOWED_UP,
  groupIn,
  rowGroup,
  type SessionStageFields,
  type StageGroup,
} from "../lifecycle/stage-groups.ts"
import { consultationRowStaged } from "./row-stages.ts"
import { stageLabel, type StageLabel } from "../lifecycle/stage-labels.ts"

// A therapy session of the day (FrontdeskSesionEntity): old status, its stamps and stage columns.
// `presentAt` is narrowed to a string: it is compared as an ISO instant.
export interface DaySession extends Omit<SessionStageFields, "presentAt"> {
  id: string
  patientId: string
  serviceId: string
  status?: string | null
  time?: string | null
  presentAt?: string | null
  patient?: {
    id?: string
    name?: string | null
    medicalRecordNumber?: string | null
  } | null
}

export interface DayConsultation {
  id: string
  pacienteId?: string | null // board rows of the consultation board (/board/rows) keep Spanish keys
  paciente?: unknown
  record?: unknown
  estado?: unknown
  presente?: unknown
  subtipo?: unknown // board's subtype catalog (e.g. nueva/seguimiento) — data-driven, see SubTipo
  medico?: unknown // the "atencion" board's doctor column (display name) — verified live 06-nov-2026
  // At least one issued (not draft, not voided) invoice today, any context, this row's center
  // (cmr-be #889). Same for every row of the same patient.
  hasInvoiceOnDay?: boolean
}

export interface DayService {
  id: string
  slug: string
  name: string
  color?: string | null
  // Who performs it — the service's own flags (Configuración → Servicios), data, not code.
  requiresTechnician?: boolean
  requiresNurse?: boolean
}

export interface PatientService {
  serviceId: string
  slug: string
  name: string
  color: string | null
  staffGroup: StaffGroup
  sessionIds: string[]
  statuses: string[] // board catalogue slugs, for labels and colours only
  groups: (StageGroup | null)[] // parallel to statuses: the stage group each session is in
  labels: (StageLabel | null)[] // parallel: the stage label each session shows (not served told apart)
}

// Who performs a service, in the order the filtered view groups the rest: technician only, nurse
// only, both, neither (owner, 14-oct-2026 — handoff patient-desk-orden-por-personal).
export type StaffGroup = 0 | 1 | 2 | 3
export function staffGroup(
  s: Pick<DayService, "requiresTechnician" | "requiresNurse"> | undefined
): StaffGroup {
  const tech = !!s?.requiresTechnician
  const nurse = !!s?.requiresNurse
  return tech && nurse ? 2 : tech ? 0 : nurse ? 1 : 3
}

export interface PatientDay {
  patientId: string
  name: string
  record: string
  services: PatientService[]
  consultationIds: string[]
  consultationStatuses: string[] // board catalogue slugs (labels, isTerminal)
  consultationGroups: (StageGroup | null)[] // parallel: the stage group of each consultation
  consultationLabels: (StageLabel | null)[] // parallel: the stage label of each consultation
  consultationSubtypes: string[] // parallel to consultationIds/consultationStatuses
  doctorName: string // the consultation's attending doctor (board's "medico" column), "" if none yet
  // The order the patient's sections (services + consultation) are drawn in, set by orderSections.
  // Absent = the configured order (services, then the consultation).
  sections?: PatientSection[]
  earliestTime: string | null // HH:MM of the first booking of the day
  presentAt: string | null // first arrival stamp (any service or the consultation) — "is anyone here",
  // for the list's own sort/row display. NEVER the undo pill: an attended consultation or a session
  // already in therapy/done still counts as "present" here, on purpose.
  consultationPresentAt: string | null // the consultation's own arrival (Consulta view: services do not count)
  // Services-only arrival, parallel to consultationPresentAt above (handoff
  // presente-verde-aunque-no-se-pueda-deshacer, 01-dic-2026 — Bayamón #103043, reverting e39a726a's
  // "only if this view can undo it" per the owner's own correction: the pill is always the green
  // «Presente ↺», exactly like before, gated on each VIEW'S OWN entity — services by its sessions,
  // consultation by its cita — never by the single cross-entity `presentAt` (that cross-contamination
  // was #103390's bug, from before e39a726a; this keeps that part fixed).
  therapiesPresentAt: string | null
  allCancelled: boolean
  // At least one of the day's consultations already has an issued invoice today (cmr-be #889) —
  // feeds isPresentWithoutInvoice below, never set from service sessions (consultations and
  // services are separate entities).
  consultationInvoiceOnDay: boolean
}

export const text = (v: unknown) =>
  typeof v === "string" ? v : v == null ? "" : String(v)
export const minIso = (a: string | null, b: string | null | undefined) =>
  !b ? a : !a || b < a ? b : a

/** What the «Presente ↺» pill shows, by view: each view's OWN entity — `services` reads
 * `therapiesPresentAt` (its sessions only), `consultation` reads `consultationPresentAt` (its cita
 * only), `all` is the earliest of whichever is present. Never the single cross-entity `presentAt`
 * the list sorts by (#103390's bug, before e39a726a): a consultation attended with no service ever
 * arrived must not light up the services view. The owner's own correction, 01-dic-2026, reverted
 * e39a726a's further narrowing to "only if this view can still undo it" — the pill is always the
 * green «Presente ↺», exactly as it was, just kept per-entity. */
export function pillPresentAt(kind: PatientKind, p: Pick<PatientDay, "therapiesPresentAt" | "consultationPresentAt">): string | null {
  if (kind === "consultation") return p.consultationPresentAt
  if (kind === "services") return p.therapiesPresentAt
  return minIso(p.therapiesPresentAt, p.consultationPresentAt)
}

// Groups readers here share (lib/lifecycle/stage-groups.ts): a cancelled or not-served row is not live.
const DONE: readonly StageGroup[] = ["done"]

// The Consulta view speaks only of the consultation: arrival is the consultation's own, and a
// patient who came for therapies but not the doctor reads «No presente» there (owner, 04-nov-2026).
export function asConsultationView(p: PatientDay): PatientDay {
  return { ...p, presentAt: p.consultationPresentAt }
}

export function groupByPatient(
  sessions: DaySession[],
  consultations: DayConsultation[],
  services: DayService[],
  isConsultationTerminal: IsTerminal = noneTerminal
): PatientDay[] {
  const svc = new Map(services.map((s) => [s.id, s]))
  const map = new Map<string, PatientDay>()
  const get = (id: string, name: string, record: string) => {
    let p = map.get(id)
    if (!p) {
      p = {
        patientId: id,
        name,
        record,
        services: [],
        consultationIds: [],
        consultationStatuses: [],
        consultationGroups: [],
        consultationLabels: [],
        consultationSubtypes: [],
        doctorName: "",
        earliestTime: null,
        presentAt: null,
        consultationPresentAt: null,
        therapiesPresentAt: null,
        allCancelled: true,
        consultationInvoiceOnDay: false,
      }
      map.set(id, p)
    }
    if (!p.name && name) p.name = name
    if (!p.record && record) p.record = record
    return p
  }

  for (const s of sessions) {
    if (!s.patientId) continue
    const p = get(
      s.patientId,
      text(s.patient?.name),
      text(s.patient?.medicalRecordNumber)
    )
    const meta = svc.get(s.serviceId)
    let ps = p.services.find((x) => x.serviceId === s.serviceId)
    if (!ps) {
      ps = {
        serviceId: s.serviceId,
        slug: meta?.slug ?? "",
        name: meta?.name ?? "",
        color: meta?.color ?? null,
        staffGroup: staffGroup(meta),
        sessionIds: [],
        statuses: [],
        groups: [],
        labels: [],
      }
      p.services.push(ps)
    }
    ps.sessionIds.push(s.id)
    ps.statuses.push(text(s.status))
    const group = rowGroup("therapy", s)
    ps.groups.push(group)
    ps.labels.push(stageLabel("therapy", s))
    const cancelled = groupIn("therapy", group, CANCELLED)
    if (!cancelled) p.allCancelled = false
    p.earliestTime = minIso(p.earliestTime, s.time ? s.time.slice(0, 5) : null)
    // A cancelled session keeps its OWN presentAt stamp (history), but it must not make the PATIENT
    // look arrived forever — found live 10-oct-2026 while building the header's "Presente": cancel a
    // walk-in session and its leftover presentAt kept outranking a genuinely pending one.
    if (!cancelled) p.presentAt = minIso(p.presentAt, s.presentAt)
    // Only a session that actually arrived (waiting or beyond) counts as present FOR SERVICES —
    // mirrors consultationPresentAt below; a session already in therapy or done still counts (Bayamón
    // #103043, 01-dic-2026): the pill tracks presence, not "can this still be undone".
    if (!cancelled && !groupIn("therapy", group, BEFORE_ARRIVAL.therapy))
      p.therapiesPresentAt = minIso(p.therapiesPresentAt, s.presentAt)
  }

  for (const c of consultations) {
    const id = text(c.pacienteId)
    if (!id) continue
    const p = get(id, text(c.paciente), text(c.record))
    p.consultationIds.push(c.id)
    p.consultationStatuses.push(text(c.estado))
    const staged = consultationRowStaged(c)
    const group = rowGroup("medical", staged)
    p.consultationGroups.push(group)
    p.consultationLabels.push(stageLabel("medical", staged))
    p.consultationSubtypes.push(text(c.subtipo))
    const doctor = text(c.medico)
    if (doctor) p.doctorName = doctor
    if (c.hasInvoiceOnDay === true) p.consultationInvoiceOnDay = true
    const cancelled = groupIn("medical", group, CANCELLED)
    if (!cancelled) p.allCancelled = false
    if (!cancelled) p.presentAt = minIso(p.presentAt, text(c.presente) || null)
    // Only a consultation that actually arrived (waiting or beyond) counts as arrived to see the doctor.
    if (!cancelled && !groupIn("medical", group, BEFORE_ARRIVAL.medical))
      p.consultationPresentAt = minIso(p.consultationPresentAt, text(c.presente) || null)
  }

  // A cancelled session is not a session (handoff patient-desk-cancelada-no-es-sesion, 14-oct-2026):
  // when the service has a live one that day, its cancelled rows are dropped — not drawn, not counted,
  // not in the chips. Only a service with nothing but cancelled rows keeps them, for a discreet mark.
  for (const p of map.values())
    for (const ps of p.services) {
      const live = ps.groups
        .map((g, i) => (groupIn("therapy", g, CANCELLED) ? -1 : i))
        .filter((i) => i >= 0)
      if (live.length === 0 || live.length === ps.groups.length) continue
      ps.sessionIds = live.map((i) => ps.sessionIds[i])
      ps.statuses = live.map((i) => ps.statuses[i])
      ps.groups = live.map((i) => ps.groups[i])
      ps.labels = live.map((i) => ps.labels[i])
    }

  // Services in the configured order (the order of `services`), not in arrival order.
  const order = new Map(services.map((s, i) => [s.id, i]))
  for (const p of map.values())
    p.services.sort(
      (a, b) => (order.get(a.serviceId) ?? 99) - (order.get(b.serviceId) ?? 99)
    )

  return sortPatients([...map.values()], isConsultationTerminal)
}

// A service is concluded when every session of it is done (attended); cancelled sessions are
// not pending, so they do not hold it open — but at least one must have been attended.
// Every session of the service that day was cancelled (the rows were kept only for a discreet mark).
export function serviceCancelledOnly(s: PatientService): boolean {
  return s.groups.length > 0 && s.groups.every((g) => groupIn("therapy", g, CANCELLED))
}

export function serviceConcluded(s: PatientService): boolean {
  const live = s.groups.filter((g) => !groupIn("therapy", g, CANCELLED))
  return live.length > 0 && live.every((g) => groupIn("therapy", g, DONE))
}

// Mirrors serviceConcluded above, for the consultation chip (owner, 01-dic-2026 — Bayamón #91611:
// EMTT and LÁSER got the green ✓ when attended, the consultation never did).
export function consultationConcluded(p: PatientDay): boolean {
  const live = p.consultationGroups.filter((g) => !groupIn("medical", g, CANCELLED))
  return live.length > 0 && live.every((g) => groupIn("medical", g, DONE))
}

// Present for the consultation today (waiting, triage, in consultation or attended) with no invoice
// issued for it yet (cmr-be #889, handoff-chip-presentes-sin-factura.md): the patient-desk "Pacientes
// sin factura" chip. Not served, booked, confirmed, no-show, cancelled and rescheduled do not count.
export function isPresentWithoutInvoice(p: PatientDay): boolean {
  if (p.consultationInvoiceOnDay) return false
  return p.consultationGroups.some((g) => groupIn("medical", g, SHOWED_UP.medical))
}

// Terminal comes from the board's status catalog (isTerminal); NEVER_SEEN only tells "finished" from
// "never seen" (no-show, cancelled or not served).

// Which consultation statuses are final, from the consultation board's definition. Empty = none known,
// so every consultation counts as still open.
// Given the row's stored word and, when known, its stage group (the group decides).
export type IsTerminal = (status: string, group?: StageGroup | null) => boolean
const noneTerminal: IsTerminal = () => false

// A patient is done for the day when nothing is still open — every service session attended or
// cancelled, every consultation in a terminal status — and something was actually attended (a session,
// or a consultation that ended without being cancelled or a no-show).
export function patientConcluded(
  p: PatientDay,
  isTerminal: IsTerminal = noneTerminal
): boolean {
  const sessions = p.services.flatMap((s) => s.groups)
  if (sessions.some((g) => !groupIn("therapy", g, CLOSED))) return false
  if (p.consultationStatuses.some((x, i) => !isTerminal(x, p.consultationGroups[i]))) return false
  return (
    sessions.some((g) => groupIn("therapy", g, DONE)) ||
    p.consultationGroups.some((g) => !groupIn("medical", g, NEVER_SEEN))
  )
}

// Rank in the list: still in progress, then done for the day (sunk to the bottom, owner 10-oct-2026),
// then fully cancelled days.
const rank = (p: PatientDay, isTerminal: IsTerminal) =>
  p.allCancelled ? 2 : patientConcluded(p, isTerminal) ? 1 : 0

// Who is here first (by arrival), then who is booked earliest, then by name — within each rank, so
// patients that sink keep among themselves the order they had.
export function sortPatients(
  list: PatientDay[],
  isTerminal: IsTerminal = noneTerminal
): PatientDay[] {
  return list.slice().sort((a, b) => {
    const ra = rank(a, isTerminal)
    const rb = rank(b, isTerminal)
    if (ra !== rb) return ra - rb
    if (a.presentAt && b.presentAt)
      return a.presentAt.localeCompare(b.presentAt)
    if (a.presentAt || b.presentAt) return a.presentAt ? -1 : 1
    if (a.earliestTime && b.earliestTime && a.earliestTime !== b.earliestTime)
      return a.earliestTime.localeCompare(b.earliestTime)
    if (a.earliestTime !== b.earliestTime) return a.earliestTime ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

// Present patient with something still waiting to be marked present: a service session still
// upcoming (added after arrival, or created by the scheduling bridge the day before) or a
// consultation still booked/confirmed. Per-row «presente» is hidden on purpose (one arrival per
// patient), so the header must offer it again or those rows stay locked (BE, 04-nov-2026: records
// 14497, 11643, 4604).
export function pendingArrivals(p: PatientDay): number {
  const sessions = p.services
    .flatMap((s) => s.groups)
    .filter((g) => groupIn("therapy", g, BEFORE_ARRIVAL.therapy)).length
  const consults = p.consultationGroups.filter((g) =>
    groupIn("medical", g, BEFORE_ARRIVAL.medical)
  ).length
  return sessions + consults
}

// Consultation view: everyone PRESENT together, in arrival order — finished or not (owner 04-nov-2026:
// the presents were split, some on top, the rest sunk below the not-yet-arrived). Then whoever has
// not arrived, by booking time; fully cancelled days last.
export function sortByArrival(list: PatientDay[]): PatientDay[] {
  const rankOf = (p: PatientDay) => (p.allCancelled ? 2 : p.presentAt ? 0 : 1)
  return list.slice().sort((a, b) => {
    const ra = rankOf(a)
    const rb = rankOf(b)
    if (ra !== rb) return ra - rb
    if (a.presentAt && b.presentAt && a.presentAt !== b.presentAt)
      return a.presentAt.localeCompare(b.presentAt)
    if (a.earliestTime && b.earliestTime && a.earliestTime !== b.earliestTime)
      return a.earliestTime.localeCompare(b.earliestTime)
    if (a.earliestTime !== b.earliestTime) return a.earliestTime ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

// Accent- and case-insensitive search over name, record and the names of the patient's services.
export function filterPatients(
  list: PatientDay[],
  query: string
): PatientDay[] {
  if (!query.trim()) return list
  return list.filter((p) =>
    matches([p.name, p.record, ...p.services.map((s) => s.name)], query)
  )
}

// What the desk shows: everyone, only patients with service sessions, or only those with a consultation.
export type PatientKind = "all" | "services" | "consultation"

export function filterByKind(
  list: PatientDay[],
  kind: PatientKind
): PatientDay[] {
  if (kind === "services") return list.filter((p) => p.services.length > 0)
  if (kind === "consultation")
    return list.filter((p) => p.consultationIds.length > 0)
  return list
}

// Narrows "Servicios" to ONE service (data-driven: whichever services the day's patients actually
// have — see servicesOfTheDay). `null` clears it. That service also moves FIRST in each patient's
// services (chips and detail), so whoever works it finds it without scrolling (owner 13-oct-2026);
// the rest follow grouped by who performs them, starting with the SAME staff as the filtered one (filter
// Vit C, a nurse service → the other nurse services next, then technician, both, neither; owner
// 14-oct-2026) — each group in the configured order (the sort is stable and the list arrives in it).
export function filterByService(
  list: PatientDay[],
  serviceId: string | null
): PatientDay[] {
  if (!serviceId) return list
  return list
    .filter((p) => p.services.some((s) => s.serviceId === serviceId))
    .map((p) => {
      const same = p.services.find((s) => s.serviceId === serviceId)!.staffGroup
      const rank = (g: StaffGroup) => (g === same ? -1 : g)
      return {
        ...p,
        services: [
          ...p.services.filter((s) => s.serviceId === serviceId),
          ...p.services
            .filter((s) => s.serviceId !== serviceId)
            .sort((a, b) => rank(a.staffGroup) - rank(b.staffGroup)),
        ],
      }
    })
}

// Narrows "Consulta" to one subtype (e.g. nueva/seguimiento — the board's own catalog, see
// TableroDefinicion.subtypes). `null` clears it.
export function filterByConsultationSubtype(
  list: PatientDay[],
  subtype: string | null
): PatientDay[] {
  if (!subtype) return list
  return list.filter((p) => p.consultationSubtypes.includes(subtype))
}

// The services actually present today, in first-seen order, for the "Servicios" sub-filter — never
// a static catalog: a service nobody has today does not clutter the dropdown. `arrived`/`attended`
// (owner, 06-nov-2026): sessions that showed up (not upcoming, not cancelled) vs. sessions
// closed (done) — by end of day they should match; the gap is exactly what's left to close.
export function servicesOfTheDay(list: PatientDay[]): {
  serviceId: string
  name: string
  color: string | null
  arrived: number
  attended: number
}[] {
  const order: string[] = []
  const meta = new Map<string, { name: string; color: string | null }>()
  const counts = new Map<string, { arrived: number; attended: number }>()
  for (const p of list) {
    for (const s of p.services) {
      if (!meta.has(s.serviceId)) {
        order.push(s.serviceId)
        meta.set(s.serviceId, { name: s.name, color: s.color })
        counts.set(s.serviceId, { arrived: 0, attended: 0 })
      }
      const c = counts.get(s.serviceId)!
      for (const g of s.groups) {
        if (groupIn("therapy", g, CANCELLED)) continue
        if (!groupIn("therapy", g, BEFORE_ARRIVAL.therapy)) c.arrived++
        if (groupIn("therapy", g, DONE)) c.attended++
      }
    }
  }
  return order.map((serviceId) => ({
    serviceId,
    ...meta.get(serviceId)!,
    ...counts.get(serviceId)!,
  }))
}

// Patients still owed a close for this service TODAY: in care (waiting, called or in therapy) but not
// yet done — the gap between servicesOfTheDay's `arrived` and `attended` counts, made clickable.
export function filterByServiceArrivedPending(
  list: PatientDay[],
  serviceId: string
): PatientDay[] {
  return filterByService(list, serviceId).filter((p) =>
    p.services.some(
      (s) =>
        s.serviceId === serviceId &&
        s.groups.some((g) => groupIn("therapy", g, IN_CARE.therapy))
    )
  )
}

// ─── Section order: what is still pending goes first (owner, 14-oct-2026) ──────────────────────────
// «Se trabaja a favor del paciente: lo que le falta es lo importante.» Handoff
// patient-desk-lo-pendiente-primero. One place for the order: chips and detail both read `sections`.

export type PatientSection =
  | { kind: "service"; service: PatientService }
  | { kind: "consultation" }

// Something of the service is still to do: a live session that is not attended.
export function servicePending(s: PatientService): boolean {
  return s.groups.some((g) => !groupIn("therapy", g, CLOSED))
}

// The consultation is still to do while any of its statuses is not terminal (board catalog).
export function consultationPending(
  p: PatientDay,
  isTerminal: IsTerminal = noneTerminal
): boolean {
  return p.consultationStatuses.some((x, i) => !isTerminal(x, p.consultationGroups[i]))
}

// The configured order: services as they come, then the consultation.
export function defaultSections(p: PatientDay): PatientSection[] {
  const out: PatientSection[] = p.services.map((service) => ({
    kind: "service",
    service,
  }))
  if (p.consultationIds.length > 0) out.push({ kind: "consultation" })
  return out
}

export function patientSections(p: PatientDay): PatientSection[] {
  return p.sections ?? defaultSections(p)
}

// Without a service filter: pending sections first, finished after, each group in the configured order.
// With one, the filter is canonical (filterByService's order) and this does not reorder anything.
export function orderSections(
  list: PatientDay[],
  opts: { serviceFiltered: boolean; isTerminal?: IsTerminal }
): PatientDay[] {
  if (opts.serviceFiltered) return list
  const isTerminal = opts.isTerminal ?? noneTerminal
  return list.map((p) => {
    const base = defaultSections(p)
    const pending = (x: PatientSection) =>
      x.kind === "service"
        ? servicePending(x.service)
        : consultationPending(p, isTerminal)
    return {
      ...p,
      sections: [...base.filter(pending), ...base.filter((x) => !pending(x))],
    }
  })
}

// With a SERVICE filter on the board, the selected patient's therapies show only the filtered one
// (owner, 11-nov: «lo mejor es mostrar lo que se filtra»); `showAll` opens the rest without clearing the
// filter. No filter (or the patient has none of it) → every section, unchanged. `hidden` = how many
// sections the filter is holding back, for the «ver todas» hint.
export function visibleSections(
  sections: PatientSection[],
  serviceFilter: string | null | undefined,
  showAll: boolean
): { sections: PatientSection[]; hidden: number } {
  if (!serviceFilter || showAll) return { sections, hidden: 0 }
  const only = sections.filter((x) => x.kind === "service" && x.service.serviceId === serviceFilter)
  if (only.length === 0) return { sections, hidden: 0 }
  return { sections: only, hidden: sections.length - only.length }
}
