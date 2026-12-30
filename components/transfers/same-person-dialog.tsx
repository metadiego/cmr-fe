"use client"

import * as React from "react"
import { useFormatter, useTranslations } from "next-intl"

import type { CenterTransferChartRef } from "@/lib/api/patient-center-transfer"
import { parseDayUTC } from "@/lib/format/fecha"
import type { AskSamePerson } from "@/lib/patients/same-person-question"
import { FormDialog } from "@/components/kit/form-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

/** The «none of these» option, next to the chart ids. */
const NONE = "none"

type Question = {
  charts: CenterTransferChartRef[]
  saidDifferentId: string | null
  answer: (v: string | null | undefined) => void
}

/**
 * «Is one of these charts this person?» (docs/specs/traslado-posible-misma-persona-handoff-fe.md):
 * `ask` opens the question and resolves with the chart's id, null for «none of them», or undefined when it
 * is closed. The host renders `dialog`. Nothing is chosen beforehand: the person has to say which one.
 */
export function useSamePersonQuestion(): {
  ask: AskSamePerson
  dialog: React.ReactNode
} {
  const t = useTranslations("patients.centerTransfer.samePerson")
  const format = useFormatter()
  const [question, setQuestion] = React.useState<Question | null>(null)
  const [choice, setChoice] = React.useState<string | null>(null)

  const ask = React.useCallback<AskSamePerson>(
    (charts, saidDifferentId) =>
      new Promise((resolve) => {
        setChoice(null)
        setQuestion({ charts, saidDifferentId, answer: resolve })
      }),
    []
  )
  const close = (v: string | null | undefined) => {
    question?.answer(v)
    setQuestion(null)
  }

  const details = (c: CenterTransferChartRef) => {
    const born = parseDayUTC(c.dateOfBirth ?? null)
    const record = c.medicalRecordNumber ?? c.record
    return [
      record ? t("record", { record }) : t("noRecord"),
      born
        ? t("born", { date: format.dateTime(born, "dayMonthYear") })
        : t("noBirthDate"),
    ].join(" · ")
  }

  const option = (value: string, title: string, detail: string) => (
    <Button
      key={value}
      type="button"
      role="radio"
      aria-checked={choice === value}
      variant={choice === value ? "default" : "outline"}
      className="h-auto w-full flex-col items-start gap-0.5 py-2 text-left whitespace-normal"
      onClick={() => setChoice(value)}
    >
      <span className="text-sm font-medium">{title}</span>
      <span className="text-xs tabular-nums opacity-80">{detail}</span>
    </Button>
  )

  const contested = question?.charts.find(
    (c) => c.id === question.saidDifferentId
  )

  const dialog = (
    <FormDialog
      open={!!question}
      onOpenChange={(o) => !o && close(undefined)}
      size="md"
      title={t("title")}
      description={t("help")}
      submitLabel={t("continue")}
      missing={choice ? [] : [t("choice")]}
      onSubmit={() => {
        if (choice) close(choice === NONE ? null : choice)
      }}
    >
      {contested && (
        <Alert variant="warning">
          <AlertDescription>
            {t("saidDifferent", { name: contested.name ?? "—" })}
          </AlertDescription>
        </Alert>
      )}
      <div role="radiogroup" aria-label={t("title")} className="space-y-2">
        {question?.charts.map((c) => option(c.id, c.name ?? "—", details(c)))}
        {option(NONE, t("none"), t("noneHelp"))}
      </div>
    </FormDialog>
  )
  return { ask, dialog }
}
