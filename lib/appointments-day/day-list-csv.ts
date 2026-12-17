// The Citas day list as CSV rows: the same columns and words as the screen (components/appointments-day/
// day-table.tsx), minus the action buttons. Pure: the screen passes its translators; serialized by
// `toCsv` (lib/caja/export.ts) through the shared report bar. Tested in day-list-csv.test.ts.
import { countsAsBooked, rowStatus, todayGroup, typeBadge, type DayListRow } from "./day-list.ts"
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
    /** `cancellation.at` (ISO), same formatting as `formatBookedAt`. */
    formatCancelledAt?: (iso: string) => string
    /** A `cancellation.reason` that is itself an i18n key, resolved to its translation; the caller
     *  checks its own translator for the key and falls back to the raw string. */
    resolveReason?: (reason: string) => string
  }
): Row[] {
  const { t, stage, nowHHmm, clinicNames, formatBookedAt, formatCancelledAt, resolveReason } = o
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
    t("col.cancellationReason"),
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
        // Same gate as the screen (day-table.tsx): `includeCancelled` only widens which rows the list
        // brings in, it does not say which ones count as cancelled — go by the row's own bookingStatus,
        // not just that the BE happened to fill `cancellation`.
        countsAsBooked(r) || !r.cancellation
          ? ""
          : [
              r.cancellation.byName ?? t("status.system"),
              formatCancelledAt && r.cancellation.at ? formatCancelledAt(r.cancellation.at) : "",
              r.cancellation.reason
                ? (resolveReason ? resolveReason(r.cancellation.reason) : r.cancellation.reason)
                : t("status.noReason"),
            ]
              .filter(Boolean)
              .join(" · "),
      ]
    }),
  ]
}
