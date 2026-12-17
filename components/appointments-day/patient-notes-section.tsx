"use client"

import * as React from "react"
import { useFormatter, useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ErrorState } from "@/components/kit/panel"
import { useSubmit } from "@/components/kit/use-submit"
import { useCanInCenter } from "@/hooks/use-can-in-center"
import { useResource } from "@/hooks/use-resource"
import { addPatientNote, listPatientNotes } from "@/lib/api/patient-notes"
import { getVisitNotes } from "@/lib/api/record-notes"
import { parseDayUTC } from "@/lib/format/fecha"
import {
  noteLines,
  otherVisitNotes,
  type PanelVisit,
} from "@/lib/appointments-day/patient-panel"
import {
  PATIENT_NOTE_MAX,
  mergeNotes,
  noteActionKey,
  noteAuthor,
  noteContext,
  notePayload,
  patientNoteCheck,
  type PatientNote,
} from "@/lib/appointments-day/patient-notes"
import { cn } from "@/lib/utils"

const WRITE_PERMISSION = "patients.notes.write"

/** The visit the notes are read from: a Citas day row, or any appointment/session of the patient. */
export type NotesTarget = {
  kind: "medical" | "service"
  id: string
  centerId: string
  patient: { id: string }
}

// The Citas patient dialog's notes (owner, 01-dic-2026): the PATIENT's notes (cmr-be #792), each with
// who wrote it and when, optionally about one visit. A new note is about the row's visit by default;
// unticked, it is a general note. The old per-visit notes (one text per appointment, no author, e.g. the
// SMS replies) stay readable underneath, collapsed. Handoff: docs/specs/patient-notes-handoff-fe.md.
export function PatientNotesSection({
  row,
  visits = [],
  onlyThisVisit = false,
  onAdded,
}: {
  row: NotesTarget
  /** The dialog's visits (both kinds), to date a note linked to another visit and list old notes. */
  visits?: PanelVisit[]
  /** Only this visit's notes and reasons (the patient record's Observaciones column). */
  onlyThisVisit?: boolean
  onAdded?: (note: PatientNote) => void
}) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const patientId = row.patient.id
  const notesRes = useResource<PatientNote[]>(
    () =>
      listPatientNotes(
        patientId,
        onlyThisVisit
          ? row.kind === "medical"
            ? { appointmentId: row.id }
            : { sessionId: row.id }
          : {}
      ),
    [patientId, onlyThisVisit, row.kind, row.id]
  )
  // Notes added here show at once, on top (the backend answers the created note).
  const [added, setAdded] = React.useState<PatientNote[]>([])
  const loaded = notesRes.state.kind === "ok" ? notesRes.state.data : []
  const notes = mergeNotes(added, loaded)
  const visitDays = new Map(visits.map((v) => [v.id, v.date]))

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">{t("notes")}</h3>
      <AddPatientNote
        row={row}
        onAdded={(n) => {
          setAdded((a) => [n, ...a])
          onAdded?.(n)
        }}
      />
      {notesRes.state.kind === "loading" && added.length === 0 ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </div>
      ) : notesRes.state.kind === "fail" ? (
        <ErrorState message={notesRes.state.message} />
      ) : notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noNotes")}</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <NoteItem
              key={n.id}
              note={n}
              context={noteContext(n, row, visitDays)}
            />
          ))}
        </ul>
      )}
      <OlderVisitNotes row={row} visits={visits} />
    </section>
  )
}

/** The add box: about this visit by default (checkbox), where the person may write patient notes. */
function AddPatientNote({
  row,
  onAdded,
}: {
  row: NotesTarget
  onAdded: (note: PatientNote) => void
}) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const canAdd = useCanInCenter(WRITE_PERMISSION, row.centerId)
  const aboutId = React.useId()
  const [text, setText] = React.useState("")
  const [aboutThisVisit, setAboutThisVisit] = React.useState(true)
  const check = patientNoteCheck(text)
  const { submitting, submit } = useSubmit(
    () =>
      addPatientNote(
        row.patient.id,
        notePayload(row, aboutThisVisit, text),
        row.centerId
      ),
    {
      successMessage: t("added"),
      onSuccess: (note) => {
        setText("")
        onAdded(note)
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id={aboutId}
            checked={aboutThisVisit}
            onCheckedChange={(v) => setAboutThisVisit(v === true)}
          />
          <Label htmlFor={aboutId} className="text-sm font-normal">
            {t("aboutThisVisit")}
          </Label>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "text-xs tabular-nums",
              check.tooLong ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {check.tooLong
              ? t("tooLong", { max: PATIENT_NOTE_MAX })
              : t("hint", { n: text.trim().length, max: PATIENT_NOTE_MAX })}
          </span>
          <Button size="sm" onClick={() => void submit()} disabled={disabled}>
            {submitting ? t("adding") : t("add")}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** One note: the text, then who wrote it, when (clinic time) and what visit it is about. */
function NoteItem({
  note,
  context,
}: {
  note: PatientNote
  context: ReturnType<typeof noteContext>
}) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const tRoot = useTranslations()
  const format = useFormatter()
  const actionKey = noteActionKey(note)
  const author = noteAuthor(note)
  const day =
    context?.kind === "visit" && context.date ? parseDayUTC(context.date) : null
  return (
    <li className="space-y-1 rounded-md border px-3 py-2">
      <p className="text-sm whitespace-pre-wrap">
        {actionKey && (
          <Badge variant="outline" className="mr-1.5 align-middle font-medium">
            {tRoot(actionKey)}
          </Badge>
        )}
        {note.text}
      </p>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
        <span>{"name" in author ? author.name : tRoot.has(author.key) ? tRoot(author.key) : t("system")}</span>
        <span aria-hidden>·</span>
        <span>{format.dateTime(new Date(note.createdAt), "dateAndTime")}</span>
        {context?.kind === "this" && (
          <Badge variant="outline" className="font-normal">
            {t("thisVisit")}
          </Badge>
        )}
        {context?.kind === "visit" && (
          <span>
            ·{" "}
            {day
              ? t("visitOf", { date: format.dateTime(day, "dayMonthYear") })
              : t("otherVisit")}
          </span>
        )}
      </p>
    </li>
  )
}

/**
 * The notes written before patient notes existed: one text per appointment or session, with no author
 * (the SMS replies land here too). This visit's first, then the patient's other visits; collapsed, and
 * shown only when there are any.
 */
function OlderVisitNotes({
  row,
  visits,
}: {
  row: NotesTarget
  visits: PanelVisit[]
}) {
  const t = useTranslations("appointmentsDay.patientDialog")
  const thisRes = useResource<string | null>(
    () => getVisitNotes(row.kind, row.id, row.centerId),
    [row.kind, row.id, row.centerId]
  )
  const thisLines =
    thisRes.state.kind === "ok" ? noteLines(thisRes.state.data) : []
  const others = otherVisitNotes(visits, row.id)
  const count =
    thisLines.length + others.reduce((n, o) => n + o.lines.length, 0)
  if (count === 0) return null
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          className="size-3.5 transition-transform group-data-[state=closed]:-rotate-90"
        />
        {t("olderNotes", { n: count })}
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 space-y-3">
        {thisLines.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">{t("thisVisit")}</p>
            <OldLines lines={thisLines} />
          </div>
        )}
        {others.map(({ visit, lines }) => (
          <div key={visit.id} className="space-y-1">
            <VisitHeading visit={visit} />
            <OldLines lines={lines} />
          </div>
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
}

function OldLines({ lines }: { lines: string[] }) {
  return (
    <ul className="space-y-1">
      {lines.map((l, i) => (
        <li
          key={i}
          className="rounded-md bg-muted/30 px-3 py-1.5 text-sm whitespace-pre-wrap"
        >
          {l}
        </li>
      ))}
    </ul>
  )
}

/** A visit's day (and time), as the dialog writes it everywhere: «jue, 4 sept · 09:00». */
export function useVisitDate() {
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
