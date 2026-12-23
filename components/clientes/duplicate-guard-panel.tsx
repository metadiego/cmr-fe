"use client"

import * as React from "react"
import { useFormatter, useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"

import type { DuplicateMatch } from "@/lib/api/patient-duplicates"
import { listRelationTypes, type RelationType } from "@/lib/api/patient-family"
import { toastError } from "@/lib/api/errors"
import { parseDayUTC } from "@/lib/format/fecha"
import { relationText } from "@/lib/patients/family"
import {
  REASON_MAX,
  REASON_MIN,
  activeRelations,
  isMaskedMatch,
  matchActions,
  matchAdvice,
  matchCenter,
  matchChoices,
  matchNeed,
  matchResolved,
  matchTitle,
  moreCount,
  phoneTail,
  reasonValid,
  type GuardAnswers,
  type MatchChoice,
} from "@/lib/patients/duplicate-guard"
import { useResource } from "@/hooks/use-resource"
import { OtherCenterMatches } from "./other-center-matches"
import { Field } from "@/components/kit/field"
import { ErrorState } from "@/components/kit/panel"
import { StatusBadge } from "@/components/kit/status-badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

/**
 * The guard's notice inside the form's footer (owner, 9-dec-2026 night): always in view next to Save,
 * while the matches and their fixes are in the panel at the bottom of the form.
 */
export function DuplicateGuardNotice({ reason }: { reason: string | null }) {
  const t = useTranslations("patients.duplicate")
  // Compact on purpose: the footer is always in view, so it must leave the form its room.
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-lg border-2 border-destructive bg-destructive/5 px-3 py-2"
    >
      <HugeiconsIcon
        icon={Alert02Icon}
        strokeWidth={2}
        className="size-5 shrink-0 text-destructive"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-destructive">
          {t("panelTitle")}
        </p>
        {reason && <p className="text-xs text-foreground">{reason}</p>}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          document
            .getElementById(PANEL_ID)
            ?.scrollIntoView({ behavior: "smooth", block: "start" })
        }
      >
        {t("showMatches")}
      </Button>
    </div>
  )
}

/** Anchor of the panel, for the footer's «Ver coincidencias». */
const PANEL_ID = "duplicate-guard-panel"

// The duplicate guard at the bottom of the shared patient form, right above the buttons
// (docs/specs/patient-duplicate-guard-handoff-fe.md; owner, 9-dec-2026 night). Every match blocks the
// save, so the panel is red and, for each match, says the problem and the way out: open the existing
// patient, type a birth date, link as family, or write a reason (kept with the user's name). Render only;
// the decisions are in lib/patients/duplicate-guard.ts and the state in hooks/use-duplicate-check.ts.

export function DuplicateGuardPanel({
  shown,
  answers,
  fechaNacimiento,
  onLink,
  onReason,
  onChoose,
  onPick,
  elsewhere = [],
  centerId,
  onBrought,
}: {
  /** The same person in another center (owner, 22-dic-2026): an amber line, with «Traer de …» when
   *  `onBrought` is given (a create: on an edit the record is already here). */
  elsewhere?: readonly DuplicateMatch[]
  centerId?: string
  onBrought?: (patientId: string) => Promise<void>
  /** The matches on screen (the save's 409 or the live check), or null. */
  shown: { matches: DuplicateMatch[]; total: number } | null
  answers: GuardAnswers
  /** The birth date typed in the form: the way out of «same person» depends on it. */
  fechaNacimiento: string
  onLink: (relatedPatientId: string, relationTypeId: string) => void
  onReason: (relatedPatientId: string, reason: string) => void
  onChoose: (relatedPatientId: string, choice: MatchChoice) => void
  /** «Usar este paciente» (create only): hand the existing patient to the host instead. */
  onPick?: (id: string) => Promise<void>
}) {
  const t = useTranslations("patients.duplicate")
  const tRoot = useTranslations()
  const [picking, setPicking] = React.useState<string | null>(null)
  const matches = shown?.matches ?? []
  // The relation catalogue is only needed where a relation can be chosen.
  const wantsRelations = matches.some((m) => matchNeed(m) !== "refused")
  const { state: relState, reload: reloadRelations } = useResource<
    RelationType[] | null
  >(
    () => (wantsRelations ? listRelationTypes() : Promise.resolve(null)),
    [wantsRelations]
  )
  const others = (
    <OtherCenterMatches
      matches={elsewhere}
      centerId={centerId}
      onBrought={onBrought}
    />
  )
  // Alone, the other-center line is the anchor of the footer's «Ver coincidencias».
  if (!shown || !matches.length)
    return elsewhere.length ? (
      <div id={PANEL_ID} className="scroll-mt-4">
        {others}
      </div>
    ) : null
  const relations =
    relState.kind === "ok" && relState.data
      ? activeRelations(relState.data)
      : []
  const relationLabel = (r: RelationType) =>
    relationText(r.labelKey, tRoot.has, tRoot) || r.slug
  const more = moreCount(shown.total, matches.length)

  async function pick(id: string) {
    if (!onPick) return
    setPicking(id)
    try {
      await onPick(id)
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setPicking(null)
    }
  }

  return (
    <>
      {others}
      <section
        id={PANEL_ID}
        aria-label={t("panelTitle")}
        className="scroll-mt-4 space-y-3 rounded-xl border-2 border-destructive bg-destructive/5 px-5 py-4"
      >
        <p className="text-sm text-foreground">{t("panelHelp")}</p>
        <ul className="space-y-3">
          {matches.map((m) => (
            <MatchCard
              key={m.id}
              m={m}
              answers={answers}
              fechaNacimiento={fechaNacimiento}
              relations={relations}
              relationsState={relState.kind}
              relationLabel={relationLabel}
              reloadRelations={reloadRelations}
              onLink={onLink}
              onReason={onReason}
              onChoose={onChoose}
              onPick={onPick ? () => void pick(m.id) : undefined}
              picking={!!picking}
            />
          ))}
        </ul>
        {more > 0 && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("more", { count: more })}
          </p>
        )}
      </section>
    </>
  )
}

function MatchCard({
  m,
  answers,
  fechaNacimiento,
  relations,
  relationsState,
  relationLabel,
  reloadRelations,
  onLink,
  onReason,
  onChoose,
  onPick,
  picking,
}: {
  m: DuplicateMatch
  answers: GuardAnswers
  fechaNacimiento: string
  relations: RelationType[]
  relationsState: string
  relationLabel: (r: RelationType) => string
  reloadRelations: () => void
  onLink: (relatedPatientId: string, relationTypeId: string) => void
  onReason: (relatedPatientId: string, reason: string) => void
  onChoose: (relatedPatientId: string, choice: MatchChoice) => void
  onPick?: () => void
  picking: boolean
}) {
  const t = useTranslations("patients.duplicate")
  const tRoot = useTranslations()
  const format = useFormatter()
  // Names as stored: no re-casing (owner rule, CLAUDE.md rule 10). A masked match (another center the
  // user cannot read) is «Paciente de {center} · …1234», with no record or birth date line.
  const masked = isMaskedMatch(m)
  const name = matchTitle(m, t) || "—"
  const center = matchCenter(m, t)
  const actions = matchActions(m)
  const choices = matchChoices(m)
  const choice = answers.choices[m.id]
  const advice = matchAdvice(m, { fechaNacimiento })
  const resolved = matchResolved(m, answers)
  const born = parseDayUTC(m.dateOfBirth)
  const phone = phoneTail(m.phoneLast4)
  const link = answers.links.find((l) => l.relatedPatientId === m.id)
  const reason = answers.reasons[m.id] ?? ""
  const reasonId = `duplicate-reason-${m.id}`
  const stepId = `duplicate-step-${m.id}`
  const reasonError =
    reason.trim() && !reasonValid(reason)
      ? t("reasonTooShort", { min: String(REASON_MIN) })
      : undefined

  return (
    <li
      className={`space-y-3 rounded-lg border bg-card px-4 py-3 ${resolved ? "border-success/50" : "border-destructive/40"}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium tabular-nums">{name}</p>
          {!masked && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {[
                center,
                m.medicalRecordNumber
                  ? t("record", { record: m.medicalRecordNumber })
                  : t("noRecord"),
                born
                  ? t("born", { date: format.dateTime(born, "dayMonthYear") })
                  : t("noBirthDate"),
                phone ? t("phone", { phone }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        {resolved ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              strokeWidth={2}
              className="size-4"
            />
            {t("resolved")}
          </span>
        ) : (
          <StatusBadge kind="duplicateRule" value={m.rule} />
        )}
        {actions.open && (
          <Button type="button" size="sm" variant="outline" asChild>
            <a
              href={`/patients/${m.id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("openRecord")}
            </a>
          </Button>
        )}
        {(actions.use || (choice === "same" && !m.otherCenter)) && onPick && (
          <Button
            type="button"
            size="sm"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={picking}
            onClick={onPick}
          >
            {t("useThis")}
          </Button>
        )}
      </div>

      {choices.length > 0 ? (
        // A match that can be cleared: the problem in one line; the question below is the instruction.
        <p className="text-sm font-medium text-destructive">
          {t(`advice.${advice.problem}`, { name })}
        </p>
      ) : (
        <dl className="space-y-1.5 text-sm">
          <div>
            <dt className="inline font-semibold text-destructive">
              {t("problemLabel")}:{" "}
            </dt>
            <dd className="inline">
              {t(`advice.${advice.problem}`, { name })}
            </dd>
          </div>
          <div>
            <dt className="inline font-semibold">{t("solutionLabel")}: </dt>
            <dd className="inline">
              {advice.solution && t(`advice.${advice.solution}`, { name })}
            </dd>
          </div>
        </dl>
      )}

      {choices.length > 0 && (
        <div className="space-y-3 rounded-md border bg-muted/40 p-3">
          {/* Step 1 (owner, 9-dec-2026 night: step by step, fool-proof): who is the new patient? */}
          <p id={`${stepId}-1`} className="text-sm font-semibold">
            {t("step1")}
          </p>
          <div
            role="radiogroup"
            aria-labelledby={`${stepId}-1`}
            className={`grid gap-2 ${choices.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
          >
            {choices.map((c) => (
              <Button
                key={c}
                type="button"
                role="radio"
                aria-checked={choice === c}
                // Red like the rest of the panel (owner, 9-dec-2026), not the app's blue primary.
                variant="outline"
                className={`h-auto py-2 whitespace-normal ${choice === c ? "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90 hover:text-destructive-foreground" : ""}`}
                onClick={() => onChoose(m.id, c)}
              >
                {t(`choice.${c}`)}
              </Button>
            ))}
          </div>

          {/* Step 2: only what the answer needs. */}
          {choice === "same" && (
            <p className="text-sm font-medium text-destructive">
              {t("choiceSameHelp")}
            </p>
          )}
          {choice === "family" && (
            <div className="space-y-1.5">
              <p id={`${stepId}-2`} className="text-sm font-semibold">
                {t("step2Family", { name })}
              </p>
              <Select
                value={link?.relationTypeId}
                onValueChange={(v) => onLink(m.id, v)}
                disabled={relationsState !== "ok"}
              >
                <SelectTrigger
                  className="w-full sm:w-72"
                  aria-labelledby={`${stepId}-2`}
                >
                  <SelectValue placeholder={t("relationPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {relations.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {relationLabel(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {relationsState === "fail" && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ErrorState message={t("relationsFailed")} />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={reloadRelations}
                  >
                    {tRoot("common.retry")}
                  </Button>
                </div>
              )}
            </div>
          )}
          {choice === "other" && (
            <div className="space-y-2">
              <Field
                label={t("step2Other")}
                htmlFor={reasonId}
                required
                error={reasonError}
              >
                <Textarea
                  id={reasonId}
                  value={reason}
                  maxLength={REASON_MAX}
                  rows={2}
                  placeholder={t("reasonPlaceholder")}
                  aria-invalid={!!reasonError || undefined}
                  aria-describedby={
                    reasonError ? `${reasonId}-error` : undefined
                  }
                  onChange={(e) => onReason(m.id, e.target.value)}
                />
              </Field>
              <p className="rounded-md border border-destructive/40 bg-card px-3 py-2 text-xs font-medium text-foreground">
                {t("reasonNote")}
              </p>
            </div>
          )}
        </div>
      )}
      {/* Where it matters: a match that is the same patient (it cannot be used from this center). */}
      {actions.otherCenterHelp &&
        (choices.length === 0 || choice === "same") && (
          <p className="text-xs text-muted-foreground">
            {t("otherCenterHelp", { center: center ?? "" })}
          </p>
        )}
    </li>
  )
}
