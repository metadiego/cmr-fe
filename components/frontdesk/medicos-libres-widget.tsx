"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { Doctor03Icon } from "@hugeicons/core-free-icons"

import type { CitaFila } from "@/lib/api/agenda-dia"
import { freeDoctors } from "@/lib/frontdesk/doctors-free"
import { listActiveDoctorAbsences } from "@/lib/api/disponibilidad"
import {
  getDoctorSummary,
  type DoctorSummaryByDoctor,
} from "@/lib/api/doctor-summary"
import { sortedByDoctor, totalCarried } from "@/lib/frontdesk/doctor-summary"
import { useResource } from "@/hooks/use-resource"
import type { QueueConsultationEntry } from "@/lib/api/frontdesk-queue"
import {
  consultationEntryName,
  consultationEntryRecord,
  inConsultationByDoctor,
} from "@/lib/frontdesk/consultation-queue"
import { StatusCountButton } from "@/components/frontdesk/status-count-button"
import { DoctorSummaryDialog } from "@/components/patient-desk/doctor-summary-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"

// Quién puede recibir un paciente AHORA MISMO: médicos con fila hoy en el tablero de Atención,
// ninguna de ellas `en_consulta`, Y sin una ausencia activa (vacaciones/permiso) hoy (owner,
// 06-nov-2026 — caso real: Gilberto Caraballo de vacaciones no debe salir "libre" solo porque nadie
// le agendó nada). Un médico sin fila hoy tampoco sale: no agendado no es lo mismo que libre.
//
// La misma ventana también dice cuánto lleva cada médico OCUPADO (owner, 18-nov-2026, vía recepción:
// "dónde ver cuántos pacientes lleva cada médico para repartir la carga"): un solo botón, sin agregar
// un ícono más a la barra ("minimalista" — el dueño pidió explícitamente que no creciera la barra).
// El detalle de un médico abre DoctorSummaryDialog, el mismo cascarón de reporte compartido.
//
// «En consulta ahora» (owner 1-dec-2026, docs/specs/medicos-en-consulta-con-su-paciente.md): the record
// and name of the patient each doctor has right now, from the desk's own queue (cmr-be #782), added
// between the two lists above without touching them. A click brings the patient up in the desk.
export function MedicosLibresWidget({
  rows,
  date,
  centroId,
  centroNombre,
  inConsultation,
  onSelectPatient,
  iconOnly = false,
}: {
  rows: CitaFila[]
  date: string
  centroId?: string
  centroNombre?: string
  inConsultation?: QueueConsultationEntry[]
  onSelectPatient?: (patientId: string) => void
  iconOnly?: boolean
}) {
  const t = useTranslations("frontdesk.medicosLibres")
  const tDoctor = useTranslations("patientDesk.doctorSummary")
  const ausenciasRes = useResource(
    () =>
      centroId ? listActiveDoctorAbsences(date, centroId) : Promise.resolve([]),
    [date, centroId]
  )
  const ausentes = React.useMemo(() => {
    const data = ausenciasRes.state.kind === "ok" ? ausenciasRes.state.data : []
    return new Set(
      data.filter((a) => a.active !== false).map((a) => a.doctorId)
    )
  }, [ausenciasRes.state])
  const libres = React.useMemo(
    () => freeDoctors(rows, ausentes),
    [rows, ausentes]
  )

  const summaryRes = useResource(
    () =>
      centroId
        ? getDoctorSummary({ date, centerId: centroId })
        : Promise.resolve(null),
    [date, centroId]
  )
  const [detailOpen, setDetailOpen] = React.useState(false)
  const [detailDoctorName, setDetailDoctorName] = React.useState<
    string | undefined
  >(undefined)
  const ocupados = React.useMemo(() => {
    const byDoctor =
      summaryRes.state.kind === "ok" && summaryRes.state.data
        ? summaryRes.state.data.totals.byDoctor
        : []
    return sortedByDoctor(byDoctor).filter((d) => d.carried > 0)
  }, [summaryRes.state])
  const enConsulta = React.useMemo(
    () => inConsultationByDoctor(inConsultation ?? []),
    [inConsultation]
  )
  const carried =
    summaryRes.state.kind === "ok" && summaryRes.state.data
      ? totalCarried(summaryRes.state.data.totals.byDoctor)
      : 0

  const ocupadoRow = (d: DoctorSummaryByDoctor) => {
    // The BE answers only attended appointments (cmr-be #638, owner 18-nov-2026: this screen is
    // "patients already seen", never scheduled ones) — the type tally now always sums to the same
    // number on the badge, so there is only one question here, not two competing ones.
    const types = d.byType.map((ty) => `${ty.name} ${ty.count}`).join(" · ")
    return (
      <button
        key={d.doctorId ?? "—"}
        type="button"
        onClick={() => {
          if (!centroId) return
          setDetailDoctorName(d.doctor ?? undefined)
          setDetailOpen(true)
        }}
        className="flex w-full flex-col gap-0.5 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
      >
        <span className="flex items-center justify-between font-medium">
          <span>{d.doctor ?? tDoctor("noDoctor")}</span>
          <Badge variant="secondary" className="tabular-nums">
            {tDoctor("attendedN", { n: d.attended })}
          </Badge>
        </span>
        {types && (
          <span className="text-xs text-muted-foreground">{types}</span>
        )}
      </button>
    )
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {iconOnly ? (
            <StatusCountButton
              icon={Doctor03Icon}
              count={libres.length}
              label={t("titulo")}
            />
          ) : (
            <Button variant="outline" size="sm" className="gap-1.5">
              <HugeiconsIcon icon={Doctor03Icon} className="size-4" />
              {t("titulo")}
              {libres.length > 0 && (
                <Badge variant="secondary" className="tabular-nums">
                  {libres.length}
                </Badge>
              )}
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel>{t("titulo")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {libres.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              {t("vacio")}
            </p>
          ) : (
            libres.map((d) => (
              <div key={d.id} className="px-2 py-1.5 text-sm font-medium">
                {d.name}
              </div>
            ))
          )}
          {enConsulta.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t("inConsultationNow")}</DropdownMenuLabel>
              {enConsulta.map((e) => {
                const record = consultationEntryRecord(e)
                return (
                  <DropdownMenuItem
                    key={e.appointmentId}
                    onSelect={() => onSelectPatient?.(e.patientId)}
                    className="flex flex-col items-start gap-0.5"
                  >
                    <span className="font-medium">
                      {e.doctorName ?? tDoctor("noDoctor")}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {[
                        record,
                        consultationEntryName(e),
                        e.minutes != null
                          ? t("minutes", { n: e.minutes })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </DropdownMenuItem>
                )
              })}
            </>
          )}
          {ocupados.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>
                {tDoctor("title")}
                {carried > 0 && ` · ${carried}`}
              </DropdownMenuLabel>
              {ocupados.map(ocupadoRow)}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {centroId && (
        <DoctorSummaryDialog
          open={detailOpen}
          onOpenChange={setDetailOpen}
          date={date}
          centerId={centroId}
          centerName={centroNombre ?? ""}
          doctorName={detailDoctorName}
        />
      )}
    </>
  )
}
