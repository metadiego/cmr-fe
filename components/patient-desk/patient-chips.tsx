"use client"

import { useTranslations } from "next-intl"

import {
  consultationConcluded,
  patientSections,
  serviceConcluded,
  type PatientDay,
} from "@/lib/frontdesk/patient-day"
import { chipStatus } from "@/lib/frontdesk/patient-chip"
import type { StageGroup } from "@/lib/lifecycle/stage-groups"
import type { StageLabel } from "@/lib/lifecycle/stage-labels"
import type { PatientDayData } from "@/hooks/use-patient-day"

// What a patient has in the day: a chip per service still to do (its color + the status of its sessions),
// the consultation included, and the finished ones by name in one quiet line below, so what is pending
// stands out but what was done still reads at a glance (owner, 26-dic-2026). Shared by the list and the table views. Split out of patient-detail.tsx
// to keep that file under the 600-line ceiling (eslint.config.mjs) once the NO_PACKAGE_TO_ATTEND gate
// landed next to it.
export function PatientChips({
  patient,
  data,
  compact,
}: {
  patient: PatientDay
  data: PatientDayData
  compact?: boolean
}) {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  // A chip's status: the row's stage label (not served reads as such) in the colour of the board status
  // of its stage group (lib/frontdesk/patient-chip.ts); the raw status only when no stage is known.
  type Status = {
    raw: string
    group: StageGroup | null
    label: StageLabel | null
  }
  const statusView = (st: Status, consult = false) => {
    const def = consult ? data.consultationDefinition : data.serviceDefinition
    const v = chipStatus(
      consult ? "medical" : "therapy",
      def?.statuses ?? [],
      st.group,
      st.label
    )
    return { text: v.labelKey ? tRoot(v.labelKey) : st.raw, color: v.color }
  }
  const consultLabel = data.consultationTab
    ? tRoot.has(data.consultationTab.labelKey)
      ? tRoot(data.consultationTab.labelKey)
      : data.consultationTab.name
    : t("consultation")
  const chip = (
    key: string,
    color: string | null,
    name: string,
    status: Status,
    consult = false
  ) => {
    const view = statusView(status, consult)
    return (
      <span
        key={key}
        className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 text-[11px] font-medium"
      >
        <span
          className="size-2 rounded-full"
          style={{
            backgroundColor: color || "var(--muted-foreground)",
          }}
          aria-hidden
        />
        <span className="uppercase">{name}</span>
        {!compact && view.text && (
          <span
            className="rounded-full px-1.5 text-[10px]"
            style={{
              backgroundColor: `${view.color ?? "#94a3b8"}22`,
              color: view.color ?? undefined,
            }}
          >
            {view.text}
          </span>
        )}
      </span>
    )
  }
  const sections = patientSections(patient)
  const isDone = (x: (typeof sections)[number]) =>
    x.kind === "service" ? serviceConcluded(x.service) : consultationConcluded(patient)
  const pending = sections.filter((x) => !isDone(x))
  const done = sections.filter(isDone)
  return (
    <div className="space-y-1">
      {pending.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {pending.map((x) =>
            x.kind === "service"
              ? chip(x.service.serviceId, x.service.color, x.service.name, {
                  raw: x.service.statuses[0] ?? "",
                  group: x.service.groups[0] ?? null,
                  label: x.service.labels[0] ?? null,
                })
              : chip(
                  "consult",
                  data.consultationTab?.color ?? null,
                  consultLabel,
                  {
                    raw: patient.consultationStatuses[0] ?? "",
                    group: patient.consultationGroups[0] ?? null,
                    label: patient.consultationLabels[0] ?? null,
                  },
                  true
                )
          )}
        </div>
      )}
      {done.length > 0 && (
        <p className="text-[11px] leading-4 text-muted-foreground">
          <span className="mr-1 font-semibold text-success-foreground" role="img" aria-label={t("serviceDone")}>
            ✓
          </span>
          <span className="uppercase">
            {done.map((x) => (x.kind === "service" ? x.service.name : consultLabel)).join(" · ")}
          </span>
        </p>
      )}
    </div>
  )
}
