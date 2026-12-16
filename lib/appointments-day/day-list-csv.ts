// The Citas day list as CSV rows: the same columns and words as the screen (components/appointments-day/
// day-table.tsx), minus the action buttons. Pure: the screen passes its translators; serialized by
// `toCsv` (lib/caja/export.ts) through the shared report bar. Tested in day-list-csv.test.ts.
import { rowStatus, todayGroup, typeBadge, type DayListRow } from "./day-list.ts"
import { formatPhone } from "../patients/phone-list.ts"

/** The `appointmentsDay` namespace translator. */
type T = (key: string, values?: Record<string, string | number>) => string
type Row = (string | number)[]

export function dayListCsv(
  rows: readonly DayListRow[],
  o: {
    t: T
    /** The lifecycle stage label (the StatusBadge catalogue). */
    stage: (s: string | null) => string
    /** Center time (HH:mm) when the day is today, to mark late rows; null for any other day. */
    nowHHmm: string | null
    /** Present when the list covers several clinics: adds the Clinic column, as the screen does. */
    clinicNames?: Map<string, string> | null
    /** `bookedAt` (ISO, never null: the caller is only given one when a row has it). */
    formatBookedAt: (iso: string) => string
  }
): Row[] {
  const { t, stage, nowHHmm, clinicNames, formatBookedAt } = o
  const head = [
    t("col.time"),
    ...(clinicNames ? [t("col.clinic")] : []),
    t("col.record"),
    t("col.patient"),
    t("col.phone"),
    t("col.type"),
    t("col.attendedBy"),
    t("col.bookedBy"),
    t("bookedBy.label"),
    t("col.bookedAt"),
    t("col.status"),
    t("csv.confirmation"),
  ]
  return [
    head,
    ...rows.map((r) => {
      const b = typeBadge(r)
      const { stage: s, confirmation: c } = rowStatus(r)
      const late = nowHHmm !== null && todayGroup(r, nowHHmm) === "late"
      return [
        r.time ?? "",
        ...(clinicNames ? [clinicNames.get(r.centerId) ?? ""] : []),
        r.patient.recordNumber ?? "",
        r.patient.name ?? "",
        formatPhone(r.patient.phone) ?? "",
        b.label ?? t(`type.${b.kind}`),
        r.attendedBy?.name ?? "",
        r.portfolioOwner ? (r.portfolioOwner.name ?? "") : t("noPortfolio"),
        r.createdBy?.name ?? "",
        r.bookedAt ? formatBookedAt(r.bookedAt) : "",
        [stage(s), late ? t("status.late") : ""].filter(Boolean).join(" · "),
        !c
          ? ""
          : c.via === "person"
            ? t("status.confirmedBy", { name: c.name ?? "—" })
            : c.via === "bridge"
              ? t("status.confirmedSheet")
              : t("status.confirmedImport"),
      ]
    }),
  ]
}
