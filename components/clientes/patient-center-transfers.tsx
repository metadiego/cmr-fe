"use client"

import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import {
  listCenterTransfers,
  type CenterTransferHop,
} from "@/lib/api/patient-center-transfer"
import { useResource } from "@/hooks/use-resource"
import { Panel } from "@/components/kit/panel"

// The patient's moves between centers, oldest first, following every chart of the person (Bayamón → Caguas
// → Bayamón…; handoff docs/specs/pasar-paciente-a-otro-centro.md). Only shown when there is at least one
// hop; each hop links to the chart on the other side. A failed read hides it: the record works without it.
export function PatientCenterTransfers({
  patientId,
  centerId,
  reloadKey,
}: {
  patientId: string
  centerId: string | undefined
  reloadKey?: number
}) {
  const t = useTranslations("patients.centerTransfer")
  const format = useFormatter()
  const res = useResource<CenterTransferHop[]>(
    () => listCenterTransfers(patientId, centerId),
    [patientId, centerId, reloadKey]
  )
  const hops = res.state.kind === "ok" ? res.state.data : []
  if (hops.length === 0) return null
  const side = (s: CenterTransferHop["from"]) =>
    s.patientId === patientId ? (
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
        {hops.map((h) => (
          <li key={h.id} className="relative border-l pl-4 text-sm">
            <span className="absolute top-1.5 -left-[5px] size-2.5 rounded-full bg-primary" />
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
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {format.dateTime(new Date(h.at), "dateAndTime")}
              {h.actor?.name ? ` · ${h.actor.name}` : ""}
              {` · ${t("hopSessions", { n: h.sessions })}`}
              {h.chartCreated ? ` · ${t("hopChartCreated")}` : ""}
            </p>
            {h.reason && (
              <p className="text-xs text-muted-foreground">{h.reason}</p>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  )
}
