// The Citas day screen's view over the rows already loaded (owner, 01-dic-2026): the "Estado" and
// "Confirmada" filters, and sorting by any column. No request: the day list is one day, already on screen.
// Type-only imports: Node runs this file's test on its own (they are erased).

import { STAGE_ORDER } from "../lifecycle/stage-order.ts"
import {
  countsAsBooked,
  isConfirmedRow,
  rowStatus,
  typeBadge,
  type DayListRow,
} from "./day-list.ts"

/** The stages of a URL's `?status=` that exist (a stale or typed value is dropped). */
export function knownStages(stages: readonly string[]): string[] {
  return stages.filter((s) => (STAGE_ORDER as readonly string[]).includes(s))
}

/** The stage a row shows in the Estado column; null = not reconciled yet. */
export function rowStage(row: DayListRow): string | null {
  return rowStatus(row).stage
}

/** Confirmed = what the "Confirmados" card counts (`isConfirmedRow`), so «Confirmada: Sí» matches it. */
export const isConfirmed = isConfirmedRow

/** The rows the Estado and Confirmada filters keep, in their original order. */
export function filterDayListView(
  rows: readonly DayListRow[],
  f: { statuses: readonly string[]; confirmed: boolean | null }
): DayListRow[] {
  const statuses = new Set(f.statuses)
  return rows.filter((r) => {
    if (statuses.size > 0) {
      const stage = rowStage(r)
      if (!stage || !statuses.has(stage)) return false
    }
    // Like the Confirmados card: a cancelled or rescheduled row is neither confirmed nor one to call.
    if (
      f.confirmed !== null &&
      (!countsAsBooked(r) || isConfirmed(r) !== f.confirmed)
    )
      return false
    return true
  })
}

/** The stages the Estado picker offers: those on the day's rows plus any picked, in lifecycle order. */
export function stageOptions(
  rows: readonly DayListRow[],
  picked: readonly string[]
): string[] {
  const present = new Set<string>(picked)
  for (const r of rows) {
    const s = rowStage(r)
    if (s) present.add(s)
  }
  return STAGE_ORDER.filter((s) => present.has(s))
}

// ---- sort -------------------------------------------------------------------------------------------

export type DaySortKey =
  | "time"
  | "record"
  | "patient"
  | "phone"
  | "type"
  | "clinic"
  | "bookedBy"
  | "bookedAt"
  | "status"
  | "confirm"

export interface DaySort {
  key: DaySortKey
  dir: "asc" | "desc"
}

type SortValue = string | number | null

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "")

/** The value a row sorts by in a column; null always sorts last, whichever the direction. */
export function daySortValue(
  row: DayListRow,
  key: DaySortKey,
  clinicNames?: ReadonlyMap<string, string> | null
): SortValue {
  switch (key) {
    case "time":
      return row.time
    case "record": {
      const rec = row.patient.recordNumber?.trim()
      if (!rec) return null
      return /^\d+$/.test(rec) ? Number(rec) : rec
    }
    case "patient":
      return row.patient.name?.trim() || null
    case "phone":
      return digits(row.patient.phone) || null
    case "type": {
      // A medical row with no type name shows its kind's badge (Nueva / Seguimiento): sort by that kind
      // rather than as empty (review of cmr-fe #179).
      const b = typeBadge(row)
      return b.label?.trim() || b.kind
    }
    case "clinic":
      return clinicNames?.get(row.centerId) ?? null
    case "bookedBy":
      return row.portfolioOwner?.name?.trim() || null
    case "bookedAt":
      return row.bookedAt
    case "status": {
      const s = rowStage(row)
      const i = s ? (STAGE_ORDER as readonly string[]).indexOf(s) : -1
      return i < 0 ? null : i
    }
    case "confirm":
      // Not confirmed first ascending: the ones still to call.
      if (!countsAsBooked(row)) return null
      return isConfirmed(row) ? 1 : 0
  }
}

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  // A record number among letters: numbers first.
  if (typeof a === "number") return -1
  if (typeof b === "number") return 1
  return String(a).localeCompare(String(b), "es", {
    sensitivity: "base",
    numeric: true,
  })
}

/**
 * The rows sorted by one column; null = the backend's order (time, no-time last). Empty values go last in
 * both directions; ties keep the backend's order.
 */
export function sortDayList(
  rows: readonly DayListRow[],
  sort: DaySort | null,
  clinicNames?: ReadonlyMap<string, string> | null
): DayListRow[] {
  if (!sort) return [...rows]
  const sign = sort.dir === "asc" ? 1 : -1
  return rows
    .map((row, i) => ({ row, i, v: daySortValue(row, sort.key, clinicNames) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) {
        if (a.v === b.v) return a.i - b.i
        return a.v === null ? 1 : -1
      }
      return sign * compareValues(a.v, b.v) || a.i - b.i
    })
    .map((x) => x.row)
}

/** A header click: a new column sorts ascending, then descending, then back to the backend's order. */
export function nextDaySort(
  current: DaySort | null,
  key: DaySortKey
): DaySort | null {
  if (!current || current.key !== key) return { key, dir: "asc" }
  return current.dir === "asc" ? { key, dir: "desc" } : null
}

const SORT_KEYS: readonly string[] = [
  "time",
  "record",
  "patient",
  "phone",
  "type",
  "clinic",
  "bookedBy",
  "bookedAt",
  "status",
  "confirm",
] satisfies DaySortKey[]

/** A table header key that this screen sorts by. */
export function isDaySortKey(key: string): key is DaySortKey {
  return SORT_KEYS.includes(key)
}

// ---- cells ------------------------------------------------------------------------------------------

/**
 * The clinic-time day an instant falls on, as DD/MM/YYYY (owner, 01-dic-2026: the Operadora cell's
 * booking day reads day/month/year). Digits only, so it carries no language. null = no date or an
 * unreadable one (legacy imports have none).
 */
export function bookedDay(
  iso: string | null | undefined,
  timeZone: string
): string | null {
  if (!iso) return null
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return `${get("day")}/${get("month")}/${get("year")}`
}

/** A phone field that holds several numbers («787-217-2233/787-247-6127»), one per entry. */
export function splitPhones(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(/[/,;]/)
    .map((p) => p.trim())
    .filter(Boolean)
}
