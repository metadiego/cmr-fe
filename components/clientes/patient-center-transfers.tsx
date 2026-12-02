"use client"

import * as React from "react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import {
  closeCenterTransfer,
  listCenterTransfers,
  type CenterTransferHop,
} from "@/lib/api/patient-center-transfer"
import { hopStatus } from "@/lib/transfers/incoming"
import { centersWhere } from "@/hooks/use-can-in-center"
import { useResource } from "@/hooks/use-resource"
import { Panel } from "@/components/kit/panel"
import { StatusBadge } from "@/components/kit/status-badge"
import { CloseTransferDialog } from "@/components/transfers/close-transfer-dialog"
import { Button } from "@/components/ui/button"

const CANCEL_PERMISSION = "patients.center.transfer"

// The patient's moves between centers, oldest first, following every chart of the person (Bayamón → Caguas
// → Bayamón…; handoff docs/specs/pasar-paciente-a-otro-centro.md). Only shown when there is at least one
// hop; each hop links to the chart on the other side. A failed read hides it: the record works without it.
// Since cmr-be #813 a move waits «Pendiente de aceptar por <destino>» until the destination answers; the
// SOURCE center may cancel it (patients.center.transfer there), with a required reason.
export function PatientCenterTransfers({
  patientId,
  centerId,
  reloadKey,
  onChanged,
}: {
  patientId: string
  centerId: string | undefined
  reloadKey?: number
  onChanged?: () => void
}) {
  const t = useTranslations("patients.centerTransfer")
  const format = useFormatter()
  const res = useResource<CenterTransferHop[]>(
    () => listCenterTransfers(patientId, centerId),
    [patientId, centerId, reloadKey]
  )
  const cancelCenters = useResource(() => centersWhere(CANCEL_PERMISSION), [])
  const canCancelIn = (clinicId: string) =>
    cancelCenters.state.kind === "ok" &&
    !!cancelCenters.state.data?.some((c) => c.id === clinicId)
  const [cancelling, setCancelling] = React.useState<CenterTransferHop | null>(
    null
  )
  const hops = res.state.kind === "ok" ? res.state.data : []
  if (hops.length === 0) return null
  const side = (s: CenterTransferHop["from"]) =>
    !s.patientId || s.patientId === patientId ? (
      <span>{s.center ?? "—"}</span>
    ) : (
      <Link
        href={`/patients/${s.patientId}`}
        className="font-medium text-primary hover:underline"
      >
        {s.center ?? "—"}
      </Link>
    )
  return (
    <Panel title={t("historyTitle")}>
      <ol className="space-y-3 px-5 py-4">
        {hops.map((h) => {
          const status = hopStatus(h)
          return (
            <li key={h.id} className="relative border-l pl-4 text-sm">
              <span
                className={
                  "absolute top-1.5 -left-[5px] size-2.5 rounded-full " +
                  (status === "aplicada"
                    ? "bg-primary"
                    : status === "pendiente"
                      ? "bg-warning"
                      : "bg-muted-foreground/40")
                }
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {side(h.from)}
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  className="size-3.5 text-muted-foreground"
                />
                {side(h.to)}
                {h.to.medicalRecordNumber && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    #{h.to.medicalRecordNumber}
                  </span>
                )}
                {status !== "aplicada" && (
                  <StatusBadge kind="transfer" value={status} />
                )}
              </div>
              {status === "pendiente" && (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium text-warning-foreground">
                    {t("awaiting", { center: h.to.center ?? "—" })}
                  </p>
                  {canCancelIn(h.from.clinicId) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7"
                      onClick={() => setCancelling(h)}
                    >
                      {t("cancelMove")}
                    </Button>
                  )}
                </div>
              )}
              <p className="text-xs text-muted-foreground tabular-nums">
                {format.dateTime(new Date(h.at), "dateAndTime")}
                {h.actor?.name ? ` · ${h.actor.name}` : ""}
                {` · ${t("hopSessions", { n: h.sessions })}`}
                {h.chartCreated ? ` · ${t("hopChartCreated")}` : ""}
              </p>
              {h.reason && (
                <p className="text-xs text-muted-foreground">{h.reason}</p>
              )}
              {status !== "pendiente" && status !== "aplicada" && (
                <p className="text-xs text-muted-foreground">
                  {t("resolved", {
                    who: h.resolvedBy?.name ?? "—",
                    reason: h.resolutionReason ?? "—",
                  })}
                </p>
              )}
            </li>
          )
        })}
      </ol>
      <CloseTransferDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={t("cancelTitle")}
        description={
          cancelling
            ? t("cancelBody", { center: cancelling.to.center ?? "—" })
            : undefined
        }
        confirmLabel={t("cancelMove")}
        recordKey={cancelling?.id ?? null}
        onConfirm={(reason) =>
          cancelling
            ? closeCenterTransfer(
                cancelling.id,
                "cancel",
                reason,
                cancelling.from.clinicId
              )
            : Promise.reject(new Error("—"))
        }
        onDone={() => {
          toast.success(t("cancelled"))
          res.refresh()
          onChanged?.()
        }}
      />
    </Panel>
  )
}
