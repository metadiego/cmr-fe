// The Citas day screen (/scheduling/booked) without React: the row of `GET appointments/day`, the query
// the filters send, the status shown, today's grouping and the URL state.
// Specs: docs/specs/citas-day-screen.md (screen), docs/specs/appointment-lifecycle-switch-fe.md §5 (API).
// Type-only imports: Node runs this file's test on its own (they are erased).

import type { BookingStatus, CareStatus } from "../lifecycle/stage-groups.ts"

export type { BookingStatus, CareStatus }
export type DayKind = "medical" | "service"
export type ConfirmedVia = "person" | "bridge" | "import"

/** A staff member named on a row; `name` is null when the id is not a staff row (old rows). */
export interface DayPerson {
  id: string
  name: string | null
}

/**
 * Only on a `cancelled`/`rescheduled` row (cmr-be #911, day-list-cancellation-reason-handoff-fe): why,
 * who, when. `reason` is sometimes itself an i18n key instead of free text (a handful of legacy rows) —
 * the caller checks the translator for it before falling back to the raw string. `byName` null = the
 * system (e.g. an unattended release), not a person.
 */
export interface DayCancellation {
  reason: string | null
  byName: string | null
  at: string
}

/**
 * One row of `GET /api/v2/appointments/day`. Typed by hand from the backend 4a hand-off (and its DTO,
 * cmr-be `day-list.dto.ts`): the backend's OpenAPI document does not describe this response body (checked
 * after `gen:api` against production, 25-nov-2026), so there is no generated type to use yet.
 */
export interface DayListRow {
  id: string
  kind: DayKind
  /**
   * `recordNumber`: the patient's record number (cmr-be docs/specs/day-list-record-number.md); null when
   * the patient has none. `phone`: the patient's preferred phone, else the main one (cmr-be #784).
   * Both optional: a backend before each change does not send it.
   */
  patient: { id: string; name: string | null; recordNumber?: string | null; phone?: string | null }
  /** "HH:mm", or null for a row with no time (sessions can lack one). */
  time: string | null
  typeLabel: string | null
  isNewPatientType: boolean
  serviceName: string | null
  bookingStatus: BookingStatus | null
  careStatus: CareStatus | null
  createdBy: DayPerson | null
  /** When the appointment was booked (cmr-be #786); null when it came from the legacy import — that
   *  date does not exist. */
  bookedAt: string | null
  /** The appointment's doctor (cmr-be #786); null when it has none. */
  doctor: DayPerson | null
  /**
   * Who attended this row (cmr-be #791): the doctor on a consultation; on a therapy session, its
   * technician, or its nurse when there is no technician. Column "Asistido por" (owner, 01-dic-2026:
   * a row with no doctor is a technician's or nurse's, not nobody's).
   */
  attendedBy: DayPerson | null
  confirmedAt: string | null
  confirmedBy: DayPerson | null
  confirmedVia: ConfirmedVia | null
  visit: { id: string; arrivedAt: string | null } | null
  centerId: string
  portfolioOwner: DayPerson | null
  allowedActions: string[]
  cancellation: DayCancellation | null
}

// ---- query ----------------------------------------------------------------------------------------

/**
 * The query of `GET /api/v2/appointments/day`, typed by hand (not in schema.d.ts yet). Lists are comma
 * separated. `staffIds` = who CREATED the row ("Booked by"); `portfolioOwnerIds` = the patient's
 * portfolio owner (`booked_by_staff_id`, "Cartera"); both sent = AND. `portfolioOwnerIds` needs the
 * backend cartera PR (feat/day-list-portfolio-filter): before it, `staffIds` also matched the owner.
 */
export interface DayListQuery {
  date: string
  centerIds?: string
  kind?: DayKind
  appointmentTypeIds?: string
  serviceIds?: string
  staffIds?: string
  portfolioOwnerIds?: string
  includeCancelled?: "true"
}

/** "Booked by" and "Cartera": me, everyone, or a staff id. */
export const BOOKED_BY_ME = "me"
export const BOOKED_BY_ALL = "all"

/** Where "booked by" is remembered on this device (per-viewer convenience, never shared state). */
export const BOOKED_BY_STORAGE_KEY = "cmr.appointmentsDay.bookedBy"
/** Where "Cartera" is remembered on this device. */
export const OWNER_STORAGE_KEY = "cmr.appointmentsDay.portfolioOwner"

/** The remembered choice, or the default (Me). Someone with no staff record cannot be "me": All. */
export function bookedByOrDefault(
  stored: string | null | undefined,
  myStaffId: string | null | undefined
): string {
  const choice = stored || BOOKED_BY_ME
  if (choice === BOOKED_BY_ME && !myStaffId) return BOOKED_BY_ALL
  return choice
}

/**
 * The "booked by" the list is read with, or null while it cannot be told yet (so the screen never reads
 * All first and then flips to Me). `myStaffId`: undefined while `me` loads, null when the person has no
 * staff record. `staffOptions`: the picker's staff ids, null while they load, [] when their request
 * failed. A remembered staff id waits for the options; one that is not among them (gone, or the list
 * failed) falls back to the default (Me, or All without a staff record), so the list always loads.
 */
export function bookedByChoice(
  stored: string | null | undefined,
  myStaffId: string | null | undefined,
  staffOptions: readonly string[] | null
): string | null {
  if (myStaffId === undefined) return null
  if (stored && stored !== BOOKED_BY_ME && stored !== BOOKED_BY_ALL) {
    if (!staffOptions) return null
    if (!staffOptions.includes(stored))
      return bookedByOrDefault(null, myStaffId)
  }
  return bookedByOrDefault(stored, myStaffId)
}

/**
 * The "Cartera" (portfolio owner) the list is read with, or null while it cannot be told yet. The URL
 * (`?owner=`) wins over the device, then the default: All. All never waits; Me waits for `me` and falls
 * back to All without a staff record; a staff id waits for the options and falls back to All when it is
 * not among them (gone, or the staff list failed: []). Same inputs as `bookedByChoice`.
 */
export function ownerChoice(
  fromUrl: string | null | undefined,
  stored: string | null | undefined,
  myStaffId: string | null | undefined,
  staffOptions: readonly string[] | null
): string | null {
  const choice = fromUrl || stored || BOOKED_BY_ALL
  if (choice === BOOKED_BY_ALL) return BOOKED_BY_ALL
  if (choice === BOOKED_BY_ME) {
    if (myStaffId === undefined) return null
    return myStaffId ? BOOKED_BY_ME : BOOKED_BY_ALL
  }
  if (!staffOptions) return null
  return staffOptions.includes(choice) ? choice : BOOKED_BY_ALL
}

/** The staff id a "me / all / id" choice stands for; null = no filter. */
function staffFor(
  choice: string | undefined,
  myStaffId: string | null | undefined
): string | null {
  if (!choice || choice === BOOKED_BY_ALL) return null
  return choice === BOOKED_BY_ME ? (myStaffId ?? null) : choice
}

// ---- appointment-type picker ----------------------------------------------------------------------

/** The slug of the new-patient medical type; the backend sets `isNewPatientType` from the same slug. */
export const NEW_PATIENT_TYPE_SLUG = "nueva"

/** One entry of the "Type" picker: a medical appointment type or a therapy service. */
export interface TypeOption {
  id: string
  /** Every id the entry stands for: one service per clinic shares one entry (same name). */
  ids: string[]
  kind: DayKind
  label: string
  isNewPatientType: boolean
}

/**
 * The picker's entries: the active medical types (`GET appointments/types`), then the center's services
 * (`GET services`, active only by default), each group sorted by name.
 */
export function typeOptions(
  types: readonly {
    id: string
    slug: string
    name: string
    active?: boolean
  }[],
  services: readonly { id: string; name: string }[]
): TypeOption[] {
  const byLabel = (a: TypeOption, b: TypeOption) =>
    a.label.localeCompare(b.label)
  const medical = types
    .filter((t) => t.active !== false)
    .map((t) => ({
      id: t.id,
      ids: [t.id],
      kind: "medical" as const,
      label: t.name,
      isNewPatientType: t.slug === NEW_PATIENT_TYPE_SLUG,
    }))
    .sort(byLabel)
  // Each clinic has its own copy of a service: one entry per name, carrying every clinic's id.
  const byName = new Map<string, TypeOption>()
  for (const s of services) {
    const key = s.name.trim().toLocaleUpperCase()
    const seen = byName.get(key)
    if (seen) {
      if (!seen.ids.includes(s.id)) seen.ids.push(s.id)
    } else
      byName.set(key, {
        id: s.id,
        ids: [s.id],
        kind: "service",
        label: s.name,
        isNewPatientType: false,
      })
  }
  const service = [...byName.values()].sort(byLabel)
  return [...medical, ...service]
}

/**
 * The picked entries the list is read with, or null while they cannot be told (a pick in the URL and the
 * options still loading: the list waits rather than reading unfiltered first). `options`: null while
 * loading, [] when their request failed (the pick is then dropped so the list always loads). Ids that
 * are not among the options are left out.
 */
export function pickedTypes(
  picked: readonly string[],
  options: readonly TypeOption[] | null
): TypeOption[] | null {
  if (picked.length === 0) return []
  if (!options) return null
  const ids = new Set(picked)
  return options.filter((o) => o.ids.some((id) => ids.has(id)))
}

/**
 * The query of the day list for the screen's filters. `picked` sends `appointmentTypeIds` and/or
 * `serviceIds`; the backend then leaves out a kind with no list of its own (only services picked = only
 * therapies). `bookedBy` → `staffIds` (creator); `portfolioOwner` → `portfolioOwnerIds`, sent only when it
 * is not All, so the default asks nothing a backend without the cartera PR does not know.
 */
export function dayListQuery(p: {
  date: string
  centerId?: string
  bookedBy: string
  portfolioOwner?: string
  myStaffId: string | null | undefined
  includeCancelled: boolean
  picked?: readonly TypeOption[]
}): DayListQuery {
  const q: DayListQuery = { date: p.date }
  if (p.centerId) q.centerIds = p.centerId
  const typeIds = (p.picked ?? [])
    .filter((o) => o.kind === "medical")
    .map((o) => o.id)
  const serviceIds = (p.picked ?? [])
    .filter((o) => o.kind === "service")
    .flatMap((o) => o.ids)
  if (typeIds.length) q.appointmentTypeIds = typeIds.join(",")
  if (serviceIds.length) q.serviceIds = serviceIds.join(",")
  const creator = staffFor(p.bookedBy, p.myStaffId)
  if (creator) q.staffIds = creator
  const owner = staffFor(p.portfolioOwner, p.myStaffId)
  if (owner) q.portfolioOwnerIds = owner
  if (p.includeCancelled) q.includeCancelled = "true"
  return q
}

/** `dayListQuery` as a query string. */
export function dayListSearch(
  p: Parameters<typeof dayListQuery>[0]
): URLSearchParams {
  return new URLSearchParams(
    Object.entries(dayListQuery(p)) as [string, string][]
  )
}

/**
 * The Type column's one badge: the row's own name (the consultation type, e.g. CONSULTA NUEVA, or the
 * therapy's service); `kind` sets its colour. `label` null = the name is missing (fall back to the kind).
 */
export function typeBadge(
  r: Pick<DayListRow, "kind" | "isNewPatientType" | "serviceName" | "typeLabel">
): { kind: "new" | "followUp" | "therapy"; label: string | null } {
  if (r.kind === "service") return { kind: "therapy", label: r.serviceName }
  return { kind: r.isNewPatientType ? "new" : "followUp", label: r.typeLabel }
}

// ---- search -----------------------------------------------------------------------------------------

const onlyDigits = (s: string) => s.replace(/\D/g, "")

/**
 * Owner, 01-dic-2026: a finder over the rows already loaded (name, phone, record), because filtering a
 * day's list by staff/type alone was too slow to work with. Case-insensitive on name; phone compares
 * digits only (787-697-8867 matches 7876978867). An empty query keeps everything.
 */
export function matchesDaySearch(
  row: Pick<DayListRow, "patient">,
  query: string
): boolean {
  const q = query.trim()
  if (!q) return true
  const qLower = q.toLocaleLowerCase()
  if (row.patient.name?.toLocaleLowerCase().includes(qLower)) return true
  if (row.patient.recordNumber?.toLocaleLowerCase().includes(qLower)) return true
  const qDigits = onlyDigits(q)
  if (qDigits && row.patient.phone && onlyDigits(row.patient.phone).includes(qDigits))
    return true
  return false
}

/** The rows a search query keeps, in their original order. */
export function filterDayListBySearch(
  rows: readonly DayListRow[],
  query: string
): DayListRow[] {
  return rows.filter((r) => matchesDaySearch(r, query))
}

// ---- status ---------------------------------------------------------------------------------------

export interface RowStatus {
  /** The stage to show (care stage once arrived, else the booking stage); null = not reconciled yet. */
  stage: BookingStatus | CareStatus | null
  /** How a still-confirmed row was confirmed; null when not confirmed or the source cannot be told. */
  confirmation: { via: ConfirmedVia; name: string | null } | null
}

export function rowStatus(row: DayListRow): RowStatus {
  if (row.careStatus) return { stage: row.careStatus, confirmation: null }
  const confirmation =
    row.bookingStatus === "confirmed" && row.confirmedVia
      ? {
          via: row.confirmedVia,
          name:
            row.confirmedVia === "person"
              ? (row.confirmedBy?.name ?? null)
              : null,
        }
      : null
  return { stage: row.bookingStatus, confirmation }
}

// ---- today ----------------------------------------------------------------------------------------

/** The day (YYYY-MM-DD) and the minute (HH:mm, 24h) at `now` in an IANA time zone. */
export function nowInZone(
  now: Date,
  timeZone: string
): { day: string; hhmm: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    hhmm: `${get("hour")}:${get("minute")}`,
  }
}

export type TodayGroup = "arrived" | "late" | "upcoming"

const STILL_BOOKED = new Set<BookingStatus | null>(["booked", "confirmed"])

/**
 * Today's group of a row at the minute `nowHHmm` (center time): arrived (has a visit or a care stage),
 * late (still booked or confirmed and its time has passed), upcoming (time ahead, or no time: a therapy
 * with no time is never late). No-show, cancelled and rescheduled rows are in no group.
 */
export function todayGroup(
  row: DayListRow,
  nowHHmm: string
): TodayGroup | null {
  if (row.visit || row.careStatus || row.bookingStatus === "arrived")
    return "arrived"
  if (!STILL_BOOKED.has(row.bookingStatus)) return null
  return row.time !== null && row.time < nowHHmm ? "late" : "upcoming"
}

export function todaySummary(
  rows: DayListRow[],
  nowHHmm: string
): Record<TodayGroup, number> {
  const out: Record<TodayGroup, number> = { arrived: 0, late: 0, upcoming: 0 }
  for (const r of rows) {
    const g = todayGroup(r, nowHHmm)
    if (g) out[g]++
  }
  return out
}

// ---- KPI cards ----------------------------------------------------------------------------------

export interface DayKpis {
  /** Not cancelled and not rescheduled (no-show and arrived included). */
  booked: number
  /**
   * Owner, 01-dic-2026: confirmed now, confirmed before arriving (`confirmedAt`), OR already at the
   * clinic — arriving is a stronger signal than a confirmation call, so a patient who walked in without
   * ever being confirmed still counts here.
   */
  confirmed: number
  /** Of those: arrived, still in the clinic's flow (not served included); done is `attended`, not this. */
  arrived: number
  /** Of those: care stage `done` — already attended and gone. */
  attended: number
}

const NOT_BOOKED = new Set<BookingStatus | null>(["cancelled", "rescheduled"])

/** Still a booking of the day (not cancelled, not rescheduled): what the Citados card counts. */
export function countsAsBooked(r: Pick<DayListRow, "bookingStatus">): boolean {
  return !NOT_BOOKED.has(r.bookingStatus)
}

/**
 * Confirmed, as the Confirmados card counts it and the screen's «Confirmada» filter keeps it (one rule,
 * so they never disagree): confirmed now, confirmed before arriving (`confirmedAt`), or already at the
 * clinic — arriving is stronger proof than a confirmation call (owner, 01-dic-2026).
 */
export function isConfirmedRow(
  r: Pick<DayListRow, "bookingStatus" | "careStatus" | "confirmedAt">
): boolean {
  return (
    r.bookingStatus === "confirmed" ||
    !!r.confirmedAt ||
    r.bookingStatus === "arrived" ||
    r.careStatus !== null
  )
}

/** The Citados / Confirmados / Presentes / Asistidos counts of the rows on screen (they follow every filter). */
export function dayKpis(rows: readonly DayListRow[]): DayKpis {
  const out: DayKpis = { booked: 0, confirmed: 0, arrived: 0, attended: 0 }
  for (const r of rows) {
    if (!countsAsBooked(r)) continue
    out.booked++
    const hasArrived = r.bookingStatus === "arrived" || r.careStatus !== null
    const attended = r.careStatus === "done"
    if (isConfirmedRow(r)) out.confirmed++
    if (attended) out.attended++
    else if (hasArrived) out.arrived++
  }
  return out
}

// ---- URL ------------------------------------------------------------------------------------------

export interface DayScreenParams {
  date: string
  includeCancelled: boolean
  /** Picked appointment-type and service ids (the "Type" picker); [] = no type filter. */
  types: string[]
  /** "Cartera" from the URL (`?owner=`): me, a staff id, or null (not in the URL; the device decides). */
  owner: string | null
  /** One clinic (`?clinic=`, or `?centro=` from older links); null = every clinic the person can read. */
  clinic: string | null
  /** The "Estado" picker (`?status=a,b`): the stages shown; [] = every stage. Filtered over loaded rows. */
  statuses: string[]
  /** The "Confirmada" filter (`?confirmed=1|0`): only confirmed, only not confirmed; null = both. */
  confirmed: boolean | null
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * `?date=&cancelled=1&types=a,b&owner=&clinic=&status=a,b&confirmed=1`; a missing or malformed day opens
 * on `today`.
 */
export function parseDayScreenParams(
  sp: URLSearchParams,
  today: string
): DayScreenParams {
  const date = sp.get("date") ?? ""
  return {
    date: DAY.test(date) ? date : today,
    includeCancelled: sp.get("cancelled") === "1",
    types: [...new Set((sp.get("types") ?? "").split(",").filter(Boolean))],
    owner: sp.get("owner") || null,
    clinic: sp.get("clinic") || sp.get("centro") || null,
    statuses: [...new Set((sp.get("status") ?? "").split(",").filter(Boolean))],
    confirmed:
      sp.get("confirmed") === "1"
        ? true
        : sp.get("confirmed") === "0"
          ? false
          : null,
  }
}

export function toDayScreenSearch(p: DayScreenParams): string {
  const parts = [`date=${p.date}`]
  if (p.includeCancelled) parts.push("cancelled=1")
  if (p.types.length)
    parts.push(`types=${p.types.map(encodeURIComponent).join(",")}`)
  if (p.owner && p.owner !== BOOKED_BY_ALL)
    parts.push(`owner=${encodeURIComponent(p.owner)}`)
  if (p.clinic) parts.push(`clinic=${encodeURIComponent(p.clinic)}`)
  if (p.statuses.length)
    parts.push(`status=${p.statuses.map(encodeURIComponent).join(",")}`)
  if (p.confirmed !== null) parts.push(`confirmed=${p.confirmed ? 1 : 0}`)
  return parts.join("&")
}

// ---- staff picker options ----------------------------------------------------------------------------

/** One option per person across the clinics' staff lists, «name lastName», sorted; nameless dropped. */
export function toStaffOptions(
  lists: readonly (readonly { id: string; name?: string | null; lastName?: string | null }[])[]
): { id: string; name: string }[] {
  const byId = new Map<string, { id: string; name: string }>()
  for (const p of lists.flat()) {
    const name = [p.name, p.lastName].filter(Boolean).join(" ")
    if (name && !byId.has(p.id)) byId.set(p.id, { id: p.id, name })
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** The person the voice assistant books as («Agendada por» opens the callback panel for her); null when the field is absent. */
export function voiceAssistantId(
  lists: readonly (readonly { id: string; voiceAssistant?: boolean }[])[]
): string | null {
  return lists.flat().find((p) => p.voiceAssistant === true)?.id ?? null
}
