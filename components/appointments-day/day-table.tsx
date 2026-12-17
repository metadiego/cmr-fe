"use client"

import * as React from "react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"

import { Badge } from "@/components/ui/badge"
import {
  DataTable,
  type Column,
  type TableSort,
} from "@/components/kit/data-table"
import { StatusBadge } from "@/components/kit/status-badge"
import {
  DayConfirmButton,
  DayRowActions,
} from "@/components/appointments-day/day-row-actions"
import { HugeiconsIcon } from "@hugeicons/react"
import { Note01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { PatientDialog } from "@/components/appointments-day/patient-dialog"
import type { ResourceState } from "@/hooks/use-resource"
import type { DayListRow } from "@/lib/api/appointments-day"
import {
  countsAsBooked,
  rowStatus,
  todayGroup,
  typeBadge,
} from "@/lib/appointments-day/day-list"
import { bookedDay, splitPhones } from "@/lib/appointments-day/day-list-view"
import { BUSINESS_TIME_ZONE } from "@/i18n/formats"
import { formatPhone } from "@/lib/patients/phone-list";

// The day's appointments of both kinds, one row each, in the backend's order (time, no-time last) or
// the column the person sorted by (the screen sorts the rows; headers marked `sortable` toggle it).
// In today mode a row not arrived whose time has passed carries a "Late" mark next to its status.
export function DayTable({
  clinicNames,
  state,
  nowHHmm,
  onReload,
  onChanged,
  sort,
  onSort,
  today,
}: {
  /** Shown as a Clinic column when the list covers several clinics; null = one clinic, no column. */
  clinicNames: Map<string, string> | null
  state: ResourceState<DayListRow[]>
  /** Center time (HH:mm) when the day shown is today; null for any other day. */
  nowHHmm: string | null
  onReload: () => void
  onChanged: () => void
  sort: TableSort | null
  onSort: (key: string) => void
  /** The center's day (YYYY-MM-DD), for the patient dialog's upcoming / recent visits. */
  today: string
}) {
  const t = useTranslations("appointmentsDay")
  // The row whose patient dialog is open (notes, contact, visits); null = closed.
  const [patientRow, setPatientRow] = React.useState<DayListRow | null>(null)

  const columns: Column<DayListRow>[] = [
    {
      key: "time",
      sortable: true,
      header: t("col.time"),
      className: "w-20",
      loadingShape: "short",
      cell: (r) => <span className="tabular-nums">{r.time ?? "—"}</span>,
    },
    {
      key: "record",
      sortable: true,
      header: t("col.record"),
      className: "w-24",
      loadingShape: "short",
      cell: (r) => (
        <span className="whitespace-nowrap tabular-nums">
          {r.patient.recordNumber || "—"}
        </span>
      ),
    },
    {
      key: "patient",
      sortable: true,
      header: t("col.patient"),
      // The table's spare width goes here (names are the longest values); every other column sizes
      // to its content, so no gap opens between Estado and Notas.
      className: "w-full",
      cell: (r) => (
        <Link
          href={`/patients/${encodeURIComponent(r.patient.id)}`}
          className="hover:text-primary hover:underline"
        >
          {r.patient.name ?? "—"}
        </Link>
      ),
    },
    {
      key: "phone",
      sortable: true,
      header: t("col.phone"),
      cell: (r) => {
        // Several numbers in one field («787-217-2233/787-247-6127»): one per line, so the column
        // is only as wide as one number.
        const phones = splitPhones(r.patient.phone)
        if (phones.length === 0) return "—"
        return (
          <div className="flex flex-col whitespace-nowrap tabular-nums">
            {phones.map((p, i) => (
              <span key={i}>{formatPhone(p)}</span>
            ))}
          </div>
        )
      },
    },
    {
      key: "type",
      sortable: true,
      header: t("col.type"),
      // The type and, under it, who attends it (owner, 01-dic-2026: one column, not two): the doctor
      // on a consultation, the technician or nurse on a therapy (cmr-be #791 `attendedBy`). The CSV
      // keeps both columns.
      cell: (r) => {
        const b = typeBadge(r)
        return (
          <div className="flex flex-col items-start gap-1">
            <Badge variant={b.kind === "new" ? "info" : "outline"} className="font-normal">
              {b.label ?? t(`type.${b.kind}`)}
            </Badge>
            {r.attendedBy?.name && (
              <span
                className="max-w-48 truncate text-xs text-muted-foreground"
                title={`${t("col.attendedBy")}: ${r.attendedBy.name}`}
              >
                {r.attendedBy.name}
              </span>
            )}
          </div>
        )
      },
    },
    ...(clinicNames
      ? [
          {
            key: "clinic",
            sortable: true,
            header: t("col.clinic"),
            cell: (r: DayListRow) => (
              <span className="whitespace-nowrap">
                {clinicNames.get(r.centerId) ?? "—"}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "bookedBy",
      sortable: true,
      // The patient's portfolio owner comes first: stats and commissions hang from it
      // (docs/specs/agendadas-la-cartera-es-lo-principal.md). Who typed the row and the day it was
      // booked are secondary: one muted line under it (owner, 01-dic-2026: no separate «Agendada el»).
      header: t("col.bookedBy"),
      // A floor: the names truncate, so without one Paciente's `w-full` would squeeze them away.
      className: "w-48",
      cell: (r) => (
        <div className="min-w-0">
          {r.portfolioOwner ? (
            <div className="truncate">{r.portfolioOwner.name ?? "—"}</div>
          ) : (
            <div className="truncate">
              <span className="rounded bg-warning px-1.5 py-0.5 text-xs font-medium text-warning-foreground">
                {t("noPortfolio")}
              </span>
            </div>
          )}
          <BookedLine row={r} />
        </div>
      ),
    },
    {
      key: "status",
      sortable: true,
      header: t("col.status"),
      // A floor (in a table a width is a minimum): the pill + «Tarde» and the confirmed-by line.
      className: "w-44",
      cell: (r) => <DayStatusCell row={r} nowHHmm={nowHHmm} />,
    },
    {
      key: "notes",
      header: t("col.notes"),
      className: "no-print w-16",
      cell: (r) => (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setPatientRow(r)}
          aria-label={t("patientDialog.open", { name: r.patient.name ?? "—" })}
          title={t("patientDialog.open", { name: r.patient.name ?? "—" })}
        >
          <HugeiconsIcon icon={Note01Icon} className="size-4" />
        </Button>
      ),
    },
    {
      key: "confirm",
      sortable: true,
      header: t("col.confirm"),
      className: "no-print w-36",
      cell: (r) => <DayConfirmButton row={r} onChanged={onChanged} />,
    },
    {
      key: "actions",
      header: t("col.actions"),
      className: "no-print w-24",
      cell: (r) => <DayRowActions row={r} onChanged={onChanged} />,
    },
  ]

  return (
    <>
      <DataTable
        columns={columns}
        state={state}
        getRowKey={(r) => `${r.kind}:${r.id}`}
        onReload={onReload}
        labels={{ empty: t("empty") }}
        sort={sort}
        onSort={onSort}
      />
      <PatientDialog
        row={patientRow}
        today={today}
        onOpenChange={(open) => !open && setPatientRow(null)}
      />
    </>
  )
}

function DayStatusCell({
  row,
  nowHHmm,
}: {
  row: DayListRow
  nowHHmm: string | null
}) {
  const t = useTranslations("appointmentsDay.status")
  const { stage, confirmation } = rowStatus(row)
  const late = nowHHmm !== null && todayGroup(row, nowHHmm) === "late"
  return (
    <div className="flex flex-col items-start gap-1">
      <span className="flex flex-wrap items-center gap-1.5">
        <StatusBadge kind="lifecycle" value={stage} />
        {late && <Badge variant="warning">{t("late")}</Badge>}
      </span>
      {confirmation && (
        // Short under the pill (the pill already says «Confirmada»): who confirmed, or where it came
        // from; the full sentence on hover and in the CSV.
        <span
          className="max-w-44 truncate text-xs text-muted-foreground"
          title={
            confirmation.via === "person"
              ? t("confirmedBy", { name: confirmation.name ?? "—" })
              : confirmation.via === "bridge"
                ? t("confirmedSheet")
                : t("confirmedImport")
          }
        >
          {confirmation.via === "person"
            ? (confirmation.name ?? "—")
            : confirmation.via === "bridge"
              ? t("short.sheet")
              : t("short.import")}
        </span>
      )}
      {/* The BE only ever fills `cancellation` on a cancelled/rescheduled row, but the "Ver canceladas"
          toggle just widens which rows the list INCLUDES — it says nothing about which ones count as
          cancelled, so the gate checks the row's own bookingStatus too, not only that the field is set. */}
      {!countsAsBooked(row) && row.cancellation && (
        <CancellationReasonLine cancellation={row.cancellation} />
      )}
    </div>
  )
}

/**
 * Why a cancelled/rescheduled row no longer counts (cmr-be #911, call center could not see it before):
 * one truncated line, same spot/style as the confirmed-by line above, full who/when/why on hover.
 */
function CancellationReasonLine({
  cancellation,
}: {
  cancellation: NonNullable<DayListRow["cancellation"]>
}) {
  const t = useTranslations("appointmentsDay.status")
  const tRoot = useTranslations()
  const format = useFormatter()
  const { reason, byName, at } = cancellation
  const reasonText = reason ? (tRoot.has(reason) ? tRoot(reason) : reason) : t("noReason")
  const who = t("cancelledBy", { name: byName ?? t("system"), when: format.dateTime(new Date(at), "dateAndTime") })
  return (
    <span className="max-w-44 truncate text-xs text-muted-foreground" title={`${who} — ${reasonText}`}>
      {reasonText}
    </span>
  )
}

/**
 * The lines under the Operadora: who booked it when that is not the owner («Agendó: …»), and the
 * clinic-time day it was booked («01/12/2026») on its own line; the full date and time on hover. Legacy imports carry no
 * booking date. Nothing to say = no line.
 */
function BookedLine({ row }: { row: DayListRow }) {
  const t = useTranslations("appointmentsDay")
  const format = useFormatter()
  const by =
    row.createdBy?.name && row.createdBy.id !== row.portfolioOwner?.id
      ? t("bookedByName", { name: row.createdBy.name })
      : null
  const at = row.bookedAt ? new Date(row.bookedAt) : null
  // Day/month/year in clinic time (owner, 01-dic-2026), whatever the app's language.
  const day = bookedDay(row.bookedAt, BUSINESS_TIME_ZONE)
  if (!by && !day) return null
  // Each on its own line (owner, 01-dic-2026): who booked it, then the day.
  return (
    <div
      className="text-xs text-muted-foreground"
      title={
        at
          ? [by, format.dateTime(at, "dateAndTime")].filter(Boolean).join(" · ")
          : undefined
      }
    >
      {by && <div className="truncate">{by}</div>}
      {day && <div className="tabular-nums">{day}</div>}
    </div>
  )
}
