"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { confirmarCita, listCitas } from "@/lib/api/citas"
import { checkInVisit } from "@/lib/api/visits"
import { toastError } from "@/lib/api/errors"
import type { EhrReadinessField } from "@/lib/api/ehr-integration"
import {
  canPresentNow,
  matchUnconfirmed,
  presentOutcome,
  type UnconfirmedAppointment,
} from "@/lib/frontdesk/unconfirmed-finder"
import { CONFIRM_PERMISSION } from "@/lib/lifecycle/confirm-on-create"
import { useResource } from "@/hooks/use-resource"
import { useCanInCenter } from "@/hooks/use-can-in-center"
import { useCitaStream } from "@/hooks/use-cita-stream"
import { Panel } from "@/components/kit/panel"
import { EhrReadinessModal } from "@/components/tablero/ehr-readiness-modal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

type Gate = { row: UnconfirmedAppointment; fields: EhrReadinessField[] }

// «Sin confirmar» under the patient-desk finder (owner 1-dec-2026, handoff
// docs/specs/buscador-del-mostrador-confirma-y-presenta.md): a booked appointment that nobody confirmed
// never reaches the desk, so typing a name or record also searches today's unconfirmed appointments of
// the center and offers «Confirmar y presente»: confirm, then the desk's own check-in (POST
// /visits/check-in, the ONE door to present since 27-nov) for that appointment only. A new patient with
// missing data gets the SAME modal as Presente, then the check-in is retried. The appointment is already
// confirmed by then, so either way the patient is brought up in the desk. Today only for now: the
// per-center look-ahead window (cmr-be #785) is not in production yet.
export function UnconfirmedMatches({
  query,
  centerId,
  date,
  today,
  onDone,
}: {
  query: string
  centerId: string | undefined
  date: string
  today: string
  onDone: (patientId: string) => void
}) {
  const t = useTranslations("patientDesk.unconfirmed")
  const tRoot = useTranslations()
  const active = !!centerId && date === today
  const canConfirm = useCanInCenter(CONFIRM_PERMISSION, centerId)
  // The check-in of a medical row needs appointments.update in the center (its OpenAPI description).
  const canPresent = useCanInCenter("appointments.update", centerId)
  const res = useResource<UnconfirmedAppointment[]>(
    () =>
      active && canConfirm
        ? listCitas(
            {
              date,
              bookingStatus: ["booked"],
              centerIds: [centerId],
              limit: 100,
            },
            centerId
          ).then((p) => p.items as unknown as UnconfirmedAppointment[])
        : Promise.resolve([]),
    [active, canConfirm, centerId, date]
  )
  useCitaStream({
    centroId: centerId ?? null,
    enabled: active && !!canConfirm,
    onInvalidate: res.refresh,
  })
  const [busy, setBusy] = React.useState<string | null>(null)
  const [gate, setGate] = React.useState<Gate | null>(null)

  const rows =
    res.state.kind === "ok" ? matchUnconfirmed(res.state.data, query) : []

  async function present(row: UnconfirmedAppointment) {
    const out = presentOutcome(
      await checkInVisit(row.patientId, row.clinicId, {
        date: row.date,
        appointmentIds: [row.id],
      }),
      row.id
    )
    if (out.kind === "needsData") {
      setGate({ row, fields: out.fields })
      return false
    }
    if (out.kind === "failed")
      toast.warning(
        out.reasons
          .map((f) =>
            f.labelKey && tRoot.has(f.labelKey)
              ? tRoot(f.labelKey)
              : (f.message ?? f.code)
          )
          .join(" · ")
      )
    return true
  }

  async function confirmAndPresent(row: UnconfirmedAppointment) {
    setBusy(row.id)
    try {
      await confirmarCita(row.id, row.clinicId)
      const withPresent = canPresentNow(row, today) && canPresent !== false
      const finished = withPresent ? await present(row) : true
      toast.success(t(withPresent && finished ? "donePresent" : "doneConfirm"))
      res.refresh()
      if (finished) onDone(row.patientId)
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setBusy(null)
    }
  }

  if (!active || canConfirm === false || (rows.length === 0 && !gate))
    return null

  return (
    <>
      {rows.length > 0 && (
        <Panel title={t("title")} description={t("hint")}>
          <ul className="divide-y">
            {rows.map((r) => {
              const withPresent =
                canPresentNow(r, today) && canPresent !== false
              return (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {r.time ?? "—"}
                      </span>
                      <span className="truncate font-medium">
                        {r.patient?.name ?? "—"}
                      </span>
                      {r.patient?.medicalRecordNumber && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          #{r.patient.medicalRecordNumber}
                        </span>
                      )}
                      {r.isFirstVisit != null && (
                        <Badge
                          variant="outline"
                          className="text-[10px] uppercase"
                        >
                          {t(r.isFirstVisit ? "new" : "followUp")}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.doctorName ?? t("noDoctor")}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => void confirmAndPresent(r)}
                  >
                    {busy === r.id
                      ? t("working")
                      : t(withPresent ? "confirmAndPresent" : "confirm")}
                  </Button>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
      {gate && (
        <EhrReadinessModal
          pacienteId={gate.row.patientId}
          faltantes={gate.fields}
          centroId={gate.row.clinicId}
          onCancel={() => {
            // Confirmed already: the desk shows them anyway, still waiting for Presente.
            const id = gate.row.patientId
            setGate(null)
            onDone(id)
          }}
          onCompleted={() => {
            const row = gate.row
            setGate(null)
            void (async () => {
              try {
                if (await present(row)) {
                  res.refresh()
                  onDone(row.patientId)
                }
              } catch (err) {
                toastError(err, tRoot)
              }
            })()
          }}
        />
      )}
    </>
  )
}
