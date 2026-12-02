"use client"

import * as React from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { toast } from "sonner"

import { getCenters, getMyCentros, type Centro } from "@/lib/api/centers"
import {
  simulateCenterTransfer,
  transferToCenter,
  type CenterTransferSimulation,
} from "@/lib/api/patient-center-transfer"
import {
  confirmedRecord,
  destinationCenters,
  sessionsMoving,
  transferBlock,
} from "@/lib/patients/center-transfer"
import { useResource } from "@/hooks/use-resource"
import { useSubmit } from "@/components/kit/use-submit"
import { useDialogForm } from "@/components/kit/use-dialog-form"
import { Field, FormDialog } from "@/components/kit/form-dialog"
import { ErrorState } from "@/components/kit/panel"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// «Pasar a otro centro» (owner 2-dec-2026: «súper fácil desde la ficha … sin que me llamen»; handoff
// docs/specs/pasar-paciente-a-otro-centro.md). Pick ANY other active center (GET /centers; the person's own
// centers if that list is not theirs to read), see the simulation (which chart is used or created, the
// packages and sessions that move, future bookings that stay, a conflict that blocks), then Confirmar
// with an optional reason. Outward and hard to undo, so Enter never fires it: only the button does.
export function PatientCenterTransferDialog({
  open,
  onOpenChange,
  patientId,
  centerId,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  patientId: string
  centerId: string | undefined
  onDone: () => void
}) {
  const t = useTranslations("patients.centerTransfer")
  const tRoot = useTranslations()
  const [form, patch] = useDialogForm(
    () => ({ dest: "", reason: "" }),
    open,
    patientId
  )
  const { dest, reason } = form
  const setDest = (v: string) => patch({ dest: v })
  const setReason = (v: string) => patch({ reason: v })

  const centersRes = useResource<Centro[]>(
    () =>
      open
        ? getCenters(1, 200).catch(() => getMyCentros())
        : Promise.resolve([]),
    [open]
  )
  const centers = destinationCenters(
    centersRes.state.kind === "ok" ? centersRes.state.data : [],
    centerId
  )
  const simRes = useResource<CenterTransferSimulation | null>(
    () =>
      open && dest
        ? simulateCenterTransfer(patientId, dest, centerId)
        : Promise.resolve(null),
    [open, dest, patientId, centerId]
  )
  const sim = simRes.state.kind === "ok" ? simRes.state.data : null
  const block = transferBlock(sim)

  const { submit, submitting } = useSubmit(
    async () => {
      if (!sim) throw new Error(t("pickCenter"))
      const out = await transferToCenter(
        patientId,
        { centerId: dest, ...(reason.trim() ? { reason: reason.trim() } : {}) },
        centerId
      )
      return { out, center: sim.destination.name }
    },
    {
      onSuccess: ({ out, center }) => {
        toast.success(
          t("done", { center, record: confirmedRecord(out.chart) ?? "—" }),
          {
            action: out.chart.id
              ? {
                  label: t("openChart"),
                  onClick: () =>
                    window.location.assign(`/patients/${out.chart.id}`),
                }
              : undefined,
          }
        )
        onOpenChange(false)
        onDone()
      },
    }
  )

  const missing = dest ? [] : [t("destination")]
  const blockedReason =
    block?.key === "heldByOther"
      ? t("heldByOther", { center: block.center, names: block.names })
      : block?.key === "duplicateCharts"
        ? t("duplicateCharts", { center: block.center, n: block.n })
        : dest && simRes.state.kind === "loading"
          ? t("simulating")
          : dest && simRes.state.kind === "fail"
            ? t("simulateFailed")
            : null

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={t("title")}
      description={t("hint")}
      onSubmit={() => {}}
      actions={[{ label: t("confirm"), onClick: () => submit() }]}
      submittingLabel={tRoot("common.saving")}
      submitting={submitting}
      missing={missing}
      blocked={!!blockedReason}
      reason={blockedReason}
    >
      <div className="space-y-4">
        <Field label={t("destination")} required htmlFor="center-transfer-dest">
          <Select value={dest} onValueChange={setDest} disabled={submitting}>
            <SelectTrigger id="center-transfer-dest" className="w-full">
              <SelectValue
                placeholder={
                  centersRes.state.kind === "loading"
                    ? tRoot("common.loading")
                    : t("pickCenter")
                }
              />
            </SelectTrigger>
            <SelectContent>
              {centers.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {dest && simRes.state.kind === "loading" && (
          <div className="space-y-2 rounded-lg border p-4" aria-busy>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        )}
        {dest && simRes.state.kind === "fail" && (
          <ErrorState message={t("simulateFailed")} />
        )}
        {sim && <SimulationSummary sim={sim} />}

        {sim && !block && (
          <Field
            label={t("reason")}
            hint={t("reasonHint")}
            htmlFor="center-transfer-reason"
          >
            <Textarea
              id="center-transfer-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              disabled={submitting}
            />
          </Field>
        )}
      </div>
    </FormDialog>
  )
}

function SimulationSummary({ sim }: { sim: CenterTransferSimulation }) {
  const t = useTranslations("patients.centerTransfer")
  const center = sim.destination.name
  const record = sim.chart.medicalRecordNumber ?? "—"
  const sessions = sessionsMoving(sim)
  const block = transferBlock(sim)
  return (
    <div className="space-y-3 rounded-lg border p-4 text-sm">
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          {t("chartLabel")}
        </p>
        <p>
          {sim.chart.action === "use"
            ? t("chartUse", { center, record })
            : t("chartCreate", { center, record })}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          {t("packagesLabel")}
        </p>
        {sim.packages.length === 0 ? (
          <p className="text-muted-foreground">{t("noPackages", { center })}</p>
        ) : (
          <ul className="space-y-1">
            {sim.packages.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span className="truncate">
                  {p.product ?? t("unnamedTreatment")}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {t("pending", { n: p.pending })}
                </span>
              </li>
            ))}
            <li className="flex justify-between gap-3 border-t pt-1 font-medium">
              <span>{t("sessionsTotal")}</span>
              <span className="tabular-nums">{sessions}</span>
            </li>
          </ul>
        )}
      </div>
      {sim.futureBookings > 0 && (
        <p className="rounded-md bg-warning/10 px-3 py-2 text-warning-foreground">
          {t("futureBookings", { n: sim.futureBookings })}
        </p>
      )}
      {block?.key === "duplicateCharts" && (
        <p className="text-xs text-muted-foreground">
          {t("mergeHint")}{" "}
          {sim.conflict?.charts?.[0]?.id && (
            <Link
              className="font-medium text-primary hover:underline"
              href={`/patients/${sim.conflict.charts[0].id}`}
            >
              {t("openChart")}
            </Link>
          )}
        </p>
      )}
    </div>
  )
}
