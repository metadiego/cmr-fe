"use client"

import * as React from "react"
import { useTranslations } from "next-intl"

import type {
  QueueConsultation,
  QueueConsultationEntry,
} from "@/lib/api/frontdesk-queue"
import {
  CONSULTATION_STAGES,
  type ConsultationStage,
  consultationEntryMinutes,
  consultationEntryName,
  consultationEntryRecord,
  consultationTotal,
} from "@/lib/frontdesk/consultation-queue"
import { fmtHora } from "@/components/frontdesk/frontdesk-board.helpers"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

// The CONSULTAS bubble of the patient-desk queue strip (owner 1-dec-2026, cmr-be #782, handoff
// docs/specs/burbuja-de-consultas.md): «N en sala · T en triaje» plus a badge with who is with the doctor, styled like the therapy
// pills next to it. The pill opens a side panel (in the room by arrival, triage, with the doctor) where a
// patient's name brings them up in the desk; the NAME «Consultas» switches the desk to the Consulta view.
export function ConsultationQueueBubble({
  consultation,
  onSelectPatient,
  onOpenConsultations,
}: {
  consultation: QueueConsultation | undefined
  onSelectPatient?: (patientId: string) => void
  onOpenConsultations?: () => void
}) {
  const t = useTranslations("patientDesk.queue.consultation")
  const [open, setOpen] = React.useState(false)
  if (!consultation || consultationTotal(consultation) === 0) return null
  const { totals } = consultation

  const pick = (patientId: string) => {
    onSelectPatient?.(patientId)
    setOpen(false)
  }
  const keyOpen = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      e.stopPropagation()
      fn()
    }
  }

  return (
    <>
      {/* A div with role="button", not a <button>: the name inside carries its own click target. */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen(true)}
        onKeyDown={keyOpen(() => setOpen(true))}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:bg-muted/60"
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-warning" />
        <span
          role="button"
          tabIndex={0}
          className="decoration-dotted underline-offset-2 hover:underline"
          title={t("openView")}
          onClick={(e) => {
            e.stopPropagation()
            onOpenConsultations?.()
          }}
          onKeyDown={keyOpen(() => onOpenConsultations?.())}
        >
          {t("name")}
        </span>
        <span className="text-muted-foreground tabular-nums empty:hidden">
          {[
            totals.waiting > 0 ? t("waiting", { n: totals.waiting }) : null,
            totals.triage > 0 ? t("inTriage", { n: totals.triage }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {/* With the doctor right now and still to be marked attended (a reminder so nobody is left open at
            day's end): ONCE, in the badge (owner 1-dec-2026), not also in the text. A count,
            not an alarm, so primary — red on the service pills means overdue. */}
        {totals.inConsultation > 0 ? (
          <span
            title={t("inConsultationBadge", { n: totals.inConsultation })}
            aria-label={t("inConsultationBadge", { n: totals.inConsultation })}
            className="-mr-1 inline-flex h-4.5 shrink-0 items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums"
          >
            {t("inConsultationShort", { n: totals.inConsultation })}
          </span>
        ) : null}
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{t("panelTitle")}</SheetTitle>
            <SheetDescription>{t("panelDescription")}</SheetDescription>
          </SheetHeader>
          {CONSULTATION_STAGES.map((stage) =>
            consultation[stage].length > 0 ? (
              <section key={stage}>
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {t(`section.${stage}`)}
                </h3>
                <ul className="space-y-1.5">
                  {consultation[stage].map((e) => (
                    <Entry
                      key={e.appointmentId}
                      entry={e}
                      stage={stage}
                      onPick={pick}
                    />
                  ))}
                </ul>
              </section>
            ) : null
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}

function Entry({
  entry: e,
  stage,
  onPick,
}: {
  entry: QueueConsultationEntry
  stage: ConsultationStage
  onPick: (patientId: string) => void
}) {
  const t = useTranslations("patientDesk.queue")
  const record = consultationEntryRecord(e)
  const minutes = consultationEntryMinutes(e, stage)
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
      <div
        role="button"
        tabIndex={0}
        title={t("openInPatientDesk")}
        onClick={() => onPick(e.patientId)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault()
            onPick(e.patientId)
          }
        }}
        className="min-w-0 cursor-pointer"
      >
        <div className="truncate font-medium underline decoration-dotted underline-offset-2">
          {consultationEntryName(e)}
        </div>
        <div className="text-xs text-muted-foreground">
          {record ? <span className="tabular-nums">#{record} · </span> : null}
          {e.doctorName ?? t("consultation.noDoctor")}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground tabular-nums">
        {minutes != null ? (
          <span className="font-mono">{t("minutesSince", { n: minutes })}</span>
        ) : null}
        {stage === "waiting" && e.arrivedAt ? (
          <span className="text-[11px]">{fmtHora(e.arrivedAt)}</span>
        ) : null}
      </div>
    </li>
  )
}
