"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { RadioGroup } from "radix-ui";

import { Field, FormDialog } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useCan } from "@/hooks/use-can";
import { apiErrorLabel } from "@/lib/api/errors";
import { putBookingSource } from "@/lib/api/booking-sources";
import { getPaciente, updatePaciente } from "@/lib/api/pacientes";
import {
  NONE_REASONS,
  NOT_LISTED,
  firstRows,
  minutesAgo,
  noneBody,
  numberToAdd,
  phonesWith,
  pickBody,
  saveBookingSource,
  sourceRows,
  type MyCallsToday,
  type NoneReason,
  type SourceRow,
} from "@/lib/comunicaciones/booking-source";
import { missingFields } from "@/lib/forms/missing";
import { formatPhone } from "@/lib/patients/phone-list";

const ROW =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-2.5 text-left text-sm outline-none transition-colors " +
  "hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 " +
  "data-[state=checked]:border-primary data-[state=checked]:bg-primary/5";

/** A big radio row: the dot, then what it says. */
function Choice({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <RadioGroup.Item value={value} className={ROW}>
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-input">
        <RadioGroup.Indicator className="size-2 rounded-full bg-primary" />
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">{children}</span>
    </RadioGroup.Item>
  );
}

/** One call: number · in/out · when, and whose number or call it is when that says something. */
function CallRow({ row, now }: { row: SourceRow; now: number }) {
  const t = useTranslations("callcenter.bookingSource");
  const format = useFormatter();
  const minutes = row.at ? minutesAgo(row.at, now) : null;
  let when: string | null = null;
  if (row.live) when = t("live");
  else if (minutes !== null) when = t("minutesAgo", { minutes });
  else if (row.at) when = format.dateTime(new Date(row.at), "time");
  const tags = [
    ...(row.isPatientNumber ? [t("patientNumber")] : []),
    ...(row.kind === "colleague" ? [row.answeredBy ? t("answeredBy", { name: row.answeredBy }) : t("answeredByOther")] : []),
  ];
  return (
    <Choice value={row.value}>
      <span className="min-w-28 font-medium tabular-nums">
        {formatPhone(row.number) ?? t(row.numberPending ? "numberPending" : "hiddenNumber")}
      </span>
      <span className="min-w-14 text-muted-foreground">{t(row.direction === "entrante" ? "inbound" : "outbound")}</span>
      {when && <span className="text-muted-foreground tabular-nums">{when}</span>}
      {tags.length > 0 && (
        <Badge variant="outline">{tags.join(" · ")}</Badge>
      )}
    </Choice>
  );
}

/**
 * «¿De qué llamada salió esta cita?», asked after a new booking when the BE does not already know
 * (cmr-be docs/specs/booking-call-picker.md §5). One answer for the whole booking, saved on each of its
 * medical appointments. Nothing is preselected, so «Guardar» needs a deliberate choice. It cannot be
 * skipped (owner, 23-dec): no X, no Cancel, Esc and outside clicks do nothing, until a save fails;
 * then Cancel appears so a broken network never traps the person (the BE guesses the source instead).
 */
export function BookingSourceDialog({
  calls,
  appointmentIds,
  patient,
  centerId,
  onClose,
}: {
  calls: MyCallsToday;
  appointmentIds: readonly string[];
  patient: { id: string; name: string };
  centerId?: string;
  onClose: () => void;
}) {
  const t = useTranslations("callcenter.bookingSource");
  const tCommon = useTranslations("common");
  const tRoot = useTranslations();
  const { can } = useCan();
  const noteId = React.useId();
  const [now] = React.useState(() => Date.now());
  // Two steps: the list of calls, or how the appointment was made without one.
  const [step, setStep] = React.useState<"call" | "none">("call");
  const [value, setValue] = React.useState<string | null>(null);
  const [showAll, setShowAll] = React.useState(false);
  const [addNumber, setAddNumber] = React.useState(false);
  const [reason, setReason] = React.useState<NoneReason | null>(null);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  // Set on the first failed save and never cleared: from then on the person may leave without answering.
  const [saveFailed, setSaveFailed] = React.useState(false);
  // The answer is saved and only the number was not added: nothing is left to do here but to know it.
  const [numberError, setNumberError] = React.useState<string | null>(null);

  const rows = sourceRows(calls);
  const first = firstRows(rows);
  const picked = rows.find((r) => r.value === value) ?? null;
  const newNumber = can("patients.update") ? numberToAdd(picked) : null;

  const body = step === "call" ? pickBody(value, calls) : noneBody(reason, note);
  const missing =
    step === "call"
      ? missingFields([[t("missingChoice"), value !== null]])
      : missingFields([
          [t("howTitle"), reason !== null],
          [t("otherNote"), reason !== "other" || note.trim() !== ""],
        ]);

  const { submitting, submit } = useSubmit(
    async (): Promise<string | null> => {
      if (!body) throw new Error(t("missingChoice"));
      setError(null);
      await saveBookingSource(appointmentIds, body, (id, b) => putBookingSource(id, b, centerId));
      if (step !== "call" || !addNumber || !newNumber) return null;
      try {
        // Read again: the save sends the whole list, so it must start from what the record has now.
        const record = await getPaciente(patient.id);
        const phones = phonesWith(record.phones ?? [], newNumber);
        if (phones) await updatePaciente(patient.id, { phones }, record.clinicId ?? centerId);
        return null;
      } catch (err) {
        return apiErrorLabel(err, tRoot);
      }
    },
    {
      onSuccess: (failedNumber) => (failedNumber === null ? onClose() : setNumberError(failedNumber)),
      onError: (err) => {
        setError(apiErrorLabel(err, tRoot));
        setSaveFailed(true);
        return true;
      },
    },
  );

  // Radix radios are buttons and swallow Enter (WAI-ARIA), so the shell's Enter-to-submit never sees
  // it: arrows choose, Enter saves once the choice is complete.
  const enterSaves = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).getAttribute("role") !== "radio") return; // «Ver más» keeps its own Enter
    if (e.key !== "Enter" || e.repeat || !body || submitting) return;
    e.preventDefault();
    void submit();
  };
  const goTo = (next: "call" | "none") => {
    setStep(next);
    setError(null);
  };

  if (numberError !== null) {
    return (
      <FormDialog
        open
        onOpenChange={onClose}
        title={t("numberNotAdded")}
        onSubmit={onClose}
        actions={[{ label: tCommon("close"), onClick: onClose }]}
        required
      >
        <div className="space-y-2 text-sm">
          <p>{t("numberNotAddedText", { number: formatPhone(newNumber) ?? "", name: patient.name })}</p>
          <p className="text-destructive">{numberError}</p>
        </div>
      </FormDialog>
    );
  }

  return (
    <FormDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      required={!saveFailed}
      missingText={step === "call" || reason === null ? t("chooseToContinue") : undefined}
      title={step === "call" ? t("title") : t("howTitle")}
      description={t("patient", { name: patient.name })}
      onSubmit={submit}
      submitting={submitting}
      missing={missing}
      notice={error ? <p className="text-sm text-destructive">{error}</p> : undefined}
      size="lg"
    >
      {step === "call" ? (
        <>
          <RadioGroup.Root
            key="call"
            value={value ?? ""}
            onValueChange={(v) => {
              setValue(v);
              setAddNumber(false);
              setError(null);
            }}
            aria-label={t("title")}
            onKeyDown={enterSaves}
            className="space-y-2"
          >
            {(showAll ? rows : first).map((r) => (
              <React.Fragment key={r.value}>
                <CallRow row={r} now={now} />
                {r.numberPending && <p className="px-4 text-xs text-muted-foreground">{t("numberPendingHint")}</p>}
              </React.Fragment>
            ))}
            {!showAll && rows.length > first.length && (
              <Button type="button" variant="link" size="sm" onClick={() => setShowAll(true)}>
                {t("showMore", { count: rows.length - first.length })}
              </Button>
            )}
            <Choice value={NOT_LISTED}>
              <span className="font-medium">{t("notListed")}</span>
            </Choice>
          </RadioGroup.Root>
          {newNumber && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm">
              <Checkbox checked={addNumber} onCheckedChange={(v) => setAddNumber(v === true)} disabled={submitting} />
              {t("addNumber", { number: formatPhone(newNumber) ?? newNumber, name: patient.name })}
            </label>
          )}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="px-0 text-muted-foreground"
            onClick={() => goTo("none")}
            disabled={submitting}
          >
            {t("none")}
          </Button>
        </>
      ) : (
        <>
          <RadioGroup.Root
            key="none"
            value={reason ?? ""}
            onValueChange={(v) => {
              setReason(v as NoneReason);
              setError(null);
            }}
            aria-label={t("howTitle")}
            onKeyDown={enterSaves}
            className="space-y-2"
          >
            {NONE_REASONS.map((r) => (
              <Choice key={r} value={r}>
                <span className="font-medium">{t(`reason.${r}`)}</span>
              </Choice>
            ))}
          </RadioGroup.Root>
          {reason === "other" && (
            <Field label={t("otherNote")} required htmlFor={noteId}>
              <Input id={noteId} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoFocus />
            </Field>
          )}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="px-0 text-muted-foreground"
            onClick={() => goTo("call")}
            disabled={submitting}
          >
            {t("back")}
          </Button>
        </>
      )}
    </FormDialog>
  );
}
