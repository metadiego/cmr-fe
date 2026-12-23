"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"

import type { CenterTransferSimulation } from "@/lib/api/patient-center-transfer"
import { sessionsMoving, transferBlock } from "@/lib/patients/center-transfer"
import { recordHeldNotice } from "@/lib/patients/previous-records"

// What a same-patient center move would do, from POST /patients/:id/transfer-to-center/simulate (handoff
// docs/specs/pasar-paciente-a-otro-centro.md): the destination chart used or created, the packages and
// sessions that move, future bookings that stay, and the conflict that blocks. Read-only.
export function CenterTransferPreview({
  sim,
}: {
  sim: CenterTransferSimulation
}) {
  const t = useTranslations("patients.centerTransfer")
  const center = sim.destination.name
  const record = sim.chart.medicalRecordNumber ?? "—"
  const sessions = sessionsMoving(sim)
  const block = transferBlock(sim)
  const possible = sim.conflict?.code === "PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER"
  const held = recordHeldNotice(sim.chart)
  return (
    <div className="space-y-3 rounded-lg border p-4 text-sm">
      <div>
        <p className="text-xs font-medium text-muted-foreground">
          {t("chartLabel")}
        </p>
        <p>
          {possible
            ? t("chartPossible", { center })
            : sim.chart.action === "use"
              ? t("chartUse", { center, record })
              : t("chartCreate", { center, record })}
        </p>
        {held && !possible && (
          <p className="mt-2 rounded-md bg-warning/10 px-3 py-2 text-warning-foreground">
            {t("recordHeldNew", held)}
          </p>
        )}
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
                  {p.sessions != null && p.sessions !== p.pending
                    ? t("movingOf", { n: p.sessions, pending: p.pending })
                    : t("pendingSessions", { n: p.pending })}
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
