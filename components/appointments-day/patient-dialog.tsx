"use client"

import * as React from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { LinkSquare02Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { ErrorState } from "@/components/kit/panel"
import { StatusBadge } from "@/components/kit/status-badge"
import {
  PatientNotesSection,
  useVisitDate,
} from "@/components/appointments-day/patient-notes-section"
import { useResource } from "@/hooks/use-resource"
import type { DayListRow } from "@/lib/api/appointments-day"
import {
  citasReadableCenterIds,
  getTiposCita,
  listCitasRango,
} from "@/lib/api/citas"
import { listSesionesRango } from "@/lib/api/frontdesk"
import { getPaciente, type Paciente } from "@/lib/api/pacientes"
import { getHistorialPaciente } from "@/lib/api/patient-therapy-history"
import {
  mergeVisits,
  splitVisits,
  visitWindow,
  type PanelVisit,
} from "@/lib/appointments-day/patient-panel"
import { formatPhone } from "@/lib/patients/phone-list";

// The Citas row's patient (owner, 01-dic-2026): who they are, their notes (PatientNotesSection: the
// patient's notes with author, cmr-be #792), and their recent and upcoming visits.
export function PatientDialog({
  row,
  today,
  onOpenChange,
}: {
  /** The row whose patient is shown; null = closed. */
  row: DayListRow | null
  /** The center's day (YYYY-MM-DD): splits upcoming from recent visits. */
  today: string
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("appointmentsDay.patientDialog")
  return (
    <Dialog open={row !== null} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
        {row && <PatientDialogBody key={row.id} row={row} today={today} />}
        {!row && <DialogTitle className="sr-only">{t("title")}</DialogTitle>}
      </DialogContent>
    </Dialog>
  )
}

function PatientDialogBody({ row, today }: { row: DayListRow; today: string }) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const patientId = row.patient.id

  const patientRes = useResource<Paciente>(
    () => getPaciente(patientId, row.centerId),
    [patientId, row.centerId]
  )
  const visitsRes = useResource<{ visits: PanelVisit[]; partial: boolean }>(
    () => loadVisits(patientId, today),
    [patientId, today]
  )
  const patient = patientRes.state.kind === "ok" ? patientRes.state.data : null
  const visits =
    visitsRes.state.kind === "ok" ? visitsRes.state.data.visits : []
  const partial = visitsRes.state.kind === "ok" && visitsRes.state.data.partial
  const { upcoming, recent } = splitVisits(visits, today)

  return (
    <>
      <DialogHeader className="flex-row items-start justify-between gap-4 space-y-0">
        <div className="min-w-0">
          <DialogTitle className="truncate">
            {row.patient.name ?? "—"}
          </DialogTitle>
          <DialogDescription className="tabular-nums">
            {t("record", { n: row.patient.recordNumber || "—" })}
          </DialogDescription>
        </div>
        <Button asChild variant="outline" size="sm" className="mr-6 shrink-0">
          <Link href={`/patients/${encodeURIComponent(patientId)}`}>
            <HugeiconsIcon icon={LinkSquare02Icon} className="size-4" />
            {t("openRecord")}
          </Link>
        </Button>
      </DialogHeader>

      <div className="-mx-6 min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-1">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border px-4 py-3 sm:grid-cols-4">
          <Fact label={t("phone")}>
            {formatPhone(row.patient.phone || patient?.primaryPhone) ?? "—"}
          </Fact>
          <Fact label={t("email")}>
            {patientRes.state.kind === "loading" ? (
              <Skeleton className="h-4 w-24" />
            ) : (
              patient?.email || "—"
            )}
          </Fact>
          <Fact label={t("owner")}>
            {row.portfolioOwner?.name ?? patient?.portfolioOwnerName ?? "—"}
          </Fact>
          <Fact label={t("clinic")}>{patient?.clinicName ?? "—"}</Fact>
        </dl>

        <PatientNotesSection row={row} visits={visits} />

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t("visits")}</h3>
          {visitsRes.state.kind === "loading" ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ) : visitsRes.state.kind === "fail" ? (
            <ErrorState message={visitsRes.state.message} />
          ) : (
            <>
              {partial && (
                <p className="text-xs text-muted-foreground">{t("partial")}</p>
              )}
              <div className="grid gap-6 sm:grid-cols-2">
                <VisitList title={t("recent")} visits={recent} />
                <VisitList title={t("upcoming")} visits={upcoming} />
              </div>
            </>
          )}
        </section>
      </div>
    </>
  )
}

/**
 * The patient's visits in `visitWindow` (a year back, six months ahead), every readable clinic: medical
 * appointments paged in full (`listCitasRango`) and therapy sessions, each with its own notes; service
 * names from the therapy history. Each read fails on its own (`partial`) so one clinic or one kind
 * that fails does not hide the rest; all of them failing is an error.
 */
async function loadVisits(
  patientId: string,
  today: string
): Promise<{ visits: PanelVisit[]; partial: boolean }> {
  const { from, to } = visitWindow(today)
  const [appointments, sessions, types, history] = await Promise.allSettled([
    citasReadableCenterIds().then((centerIds) =>
      listCitasRango({ from, to, patientId, centerIds })
    ),
    listSesionesRango({ desde: from, hasta: to, pacienteId: patientId }),
    getTiposCita(),
    getHistorialPaciente(patientId),
  ])
  if (appointments.status === "rejected" && sessions.status === "rejected")
    throw appointments.reason
  const ok = <T,>(r: PromiseSettledResult<T>, empty: T) =>
    r.status === "fulfilled" ? r.value : empty
  return {
    visits: mergeVisits({
      appointments: ok(appointments, []).map((c) => ({
        ...c,
        // v2 renames notas → notes; the generated type may lag behind.
        notes: (c as { notes?: string | null }).notes ?? null,
      })),
      sessions: ok(sessions, []).map((s) => ({
        ...s,
        notes: (s as { notes?: string | null }).notes ?? null,
      })),
      typeNames: new Map(ok(types, []).map((x) => [x.id, x.name])),
      sessionLabels: new Map(ok(history, []).map((h) => [h.id, h.serviceName])),
    }),
    partial:
      appointments.status === "rejected" || sessions.status === "rejected",
  }
}

function Fact({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm tabular-nums">{children}</dd>
    </div>
  )
}

function VisitList({ title, visits }: { title: string; visits: PanelVisit[] }) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const when = useVisitDate()
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      {visits.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noVisits")}</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {visits.map((v) => (
            <li
              key={`${v.kind}:${v.id}`}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm">{v.label ?? "—"}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {when(v)}
                </p>
              </div>
              {v.stage && <StatusBadge kind="lifecycle" value={v.stage} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
