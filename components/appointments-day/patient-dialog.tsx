"use client"

import * as React from "react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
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
import { Textarea } from "@/components/ui/textarea"
import { StatusBadge } from "@/components/kit/status-badge"
import { useSubmit } from "@/components/kit/use-submit"
import { Skeleton } from "@/components/ui/skeleton"
import { useCanInCenter } from "@/hooks/use-can-in-center"
import { useResource } from "@/hooks/use-resource"
import type { DayListRow } from "@/lib/api/appointments-day"
import { getTiposCita, listCitasEveryCenter } from "@/lib/api/citas"
import { getPaciente, type Paciente } from "@/lib/api/pacientes"
import { getHistorialPaciente } from "@/lib/api/patient-therapy-history"
import {
  addAppointmentNote,
  addSessionNote,
  getVisitNotes,
} from "@/lib/api/record-notes"
import { parseDayUTC } from "@/lib/format/fecha"
import {
  NOTE_MAX,
  noteCheck,
  noteLines,
  otherVisitNotes,
  splitVisits,
  visitStage,
  type PanelVisit,
} from "@/lib/appointments-day/patient-panel"
import { cn } from "@/lib/utils"

// The Citas row's patient (owner, 01-dic-2026): who they are, the notes, and adding a note in one step.
// Notes live on each visit (the backend has no patient-level notes): a new note is appended to THIS
// row's appointment or session; the notes of the patient's other medical appointments are listed below.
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
  const notesRes = useResource<string | null>(
    () => getVisitNotes(row.kind, row.id, row.centerId),
    [row.kind, row.id, row.centerId]
  )
  const visitsRes = useResource<PanelVisit[]>(
    () => loadVisits(patientId),
    [patientId]
  )
  // The note just added shows at once (the backend answers the whole notes field).
  const [notes, setNotes] = React.useState<string | null | undefined>(undefined)
  const current =
    notes !== undefined
      ? notes
      : notesRes.state.kind === "ok"
        ? notesRes.state.data
        : null

  const patient = patientRes.state.kind === "ok" ? patientRes.state.data : null
  const visits = visitsRes.state.kind === "ok" ? visitsRes.state.data : []
  const others = otherVisitNotes(visits, row.id)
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
            {row.patient.phone || patient?.phone || "—"}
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

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t("notes")}</h3>
          <AddNote row={row} onAdded={setNotes} />
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t("thisVisit")}
            </p>
            {notesRes.state.kind === "loading" && notes === undefined ? (
              <Skeleton className="h-4 w-2/3" />
            ) : notesRes.state.kind === "fail" && notes === undefined ? (
              <p className="text-sm text-destructive">
                {notesRes.state.message}
              </p>
            ) : (
              <NoteList lines={noteLines(current)} empty={t("noNotes")} />
            )}
          </div>
          {others.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t("otherVisits")}
              </p>
              {others.map(({ visit, lines }) => (
                <div key={visit.id} className="space-y-1">
                  <VisitHeading visit={visit} />
                  <NoteList lines={lines} empty="" />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t("visits")}</h3>
          {visitsRes.state.kind === "loading" ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ) : visitsRes.state.kind === "fail" ? (
            <p className="text-sm text-destructive">
              {visitsRes.state.message}
            </p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2">
              <VisitList title={t("recent")} visits={recent} />
              <VisitList title={t("upcoming")} visits={upcoming} />
            </div>
          )}
        </section>
      </div>
    </>
  )
}

/** The patient's medical appointments (with their notes) and therapy history, every readable clinic. */
async function loadVisits(patientId: string): Promise<PanelVisit[]> {
  const [citas, types, therapies] = await Promise.all([
    listCitasEveryCenter({ patientId, limit: 100 }).then((r) => r.items ?? []),
    getTiposCita().catch(() => []),
    getHistorialPaciente(patientId).catch(() => []),
  ])
  const typeName = new Map(types.map((x) => [x.id, x.name]))
  return [
    ...citas.map(
      (c): PanelVisit => ({
        id: c.id,
        kind: "medical",
        date: c.date,
        time: c.time,
        label: typeName.get(c.appointmentTypeId) ?? null,
        stage: visitStage(c),
        notes: c.notes,
        clinicName: c.clinicName ?? null,
      })
    ),
    ...therapies.map(
      (s): PanelVisit => ({
        id: s.id,
        kind: "service",
        date: s.date,
        time: null,
        label: s.serviceName,
        stage: visitStage(s),
        notes: null,
      })
    ),
  ]
}

/** The add-note box: appended to the row's appointment or session, where the person may change it. */
function AddNote({
  row,
  onAdded,
}: {
  row: DayListRow
  onAdded: (notes: string | null) => void
}) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const canAdd = useCanInCenter(
    row.kind === "medical" ? "appointments.update" : "frontdesk.update",
    row.centerId
  )
  const [text, setText] = React.useState("")
  const check = noteCheck(text)
  const { submitting, submit } = useSubmit(
    () =>
      row.kind === "medical"
        ? addAppointmentNote(row.id, text.trim(), row.centerId)
        : addSessionNote(row.id, text.trim(), row.centerId),
    {
      successMessage: t("added"),
      onSuccess: (r) => {
        setText("")
        onAdded(r.notes)
      },
    }
  )
  if (canAdd === false)
    return <p className="text-sm text-muted-foreground">{t("cannotAdd")}</p>
  const disabled = canAdd === null || check.empty || check.tooLong || submitting
  return (
    <div className="space-y-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // ⌘/Ctrl + Enter adds; Enter alone is a new line.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            if (!disabled) void submit()
          }
        }}
        placeholder={t("placeholder")}
        aria-label={t("placeholder")}
        rows={3}
        autoFocus
      />
      <div className="flex items-center justify-between gap-3">
        <span
          className={cn(
            "text-xs tabular-nums",
            check.tooLong ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {check.tooLong
            ? t("tooLong", { max: NOTE_MAX })
            : t("hint", { n: text.trim().length, max: NOTE_MAX })}
        </span>
        <Button size="sm" onClick={() => void submit()} disabled={disabled}>
          {submitting ? t("adding") : t("add")}
        </Button>
      </div>
    </div>
  )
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

function NoteList({ lines, empty }: { lines: string[]; empty: string }) {
  if (lines.length === 0)
    return empty ? (
      <p className="text-sm text-muted-foreground">{empty}</p>
    ) : null
  return (
    <ul className="space-y-1">
      {lines.map((l, i) => (
        <li
          key={i}
          className="rounded-md border bg-muted/30 px-3 py-1.5 text-sm whitespace-pre-wrap"
        >
          {l}
        </li>
      ))}
    </ul>
  )
}

function useVisitDate() {
  const format = useFormatter()
  return (v: PanelVisit) => {
    const d = parseDayUTC(v.date)
    const day = d ? format.dateTime(d, "dayWeekdayShort") : v.date
    return v.time ? `${day} · ${v.time}` : day
  }
}

function VisitHeading({ visit }: { visit: PanelVisit }) {
  const when = useVisitDate()
  return (
    <p className="text-xs text-muted-foreground tabular-nums">
      {when(visit)}
      {visit.label && ` · ${visit.label}`}
    </p>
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
