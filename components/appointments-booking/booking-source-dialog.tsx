"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { RadioGroup } from "radix-ui";

import { FormDialog } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { Badge } from "@/components/ui/badge";
import { apiErrorLabel } from "@/lib/api/errors";
import { putBookingSource } from "@/lib/api/booking-sources";
import {
  callRowValue,
  isJustEndedCall,
  numberPendingShown,
  otherTodayOpen,
  pickBody,
  pickFromValue,
  saveBookingSource,
  sourceOptions,
  type CurrentCall,
  type MyCall,
  type MyCallsToday,
} from "@/lib/comunicaciones/booking-source";
import { missingFields } from "@/lib/forms/missing";
import { formatPhone } from "@/lib/patients/phone-list";
import { cn } from "@/lib/utils";

function CallText({ call, withDirection }: { call: MyCall; withDirection?: boolean }) {
  const t = useTranslations("callcenter.bookingSource");
  const format = useFormatter();
  const parts = [
    formatPhone(call.number) ?? t("hiddenNumber"),
    format.dateTime(new Date(call.answeredAt), "time"),
    ...(withDirection ? [call.direction === "entrante" ? t("inbound") : t("outbound")] : []),
  ];
  return <span className="tabular-nums text-muted-foreground">{parts.join(" · ")}</span>;
}

/** The call in progress: number · started at · in/out (it has no answer time from the list yet). */
function CurrentText({ call }: { call: CurrentCall }) {
  const t = useTranslations("callcenter.bookingSource");
  const format = useFormatter();
  const parts = [
    formatPhone(call.number) ?? (numberPendingShown(call) ? t("numberPending") : t("hiddenNumber")),
    ...(call.startedAt ? [format.dateTime(new Date(call.startedAt), "time")] : []),
    call.direction === "entrante" ? t("inbound") : t("outbound"),
  ];
  return <span className="tabular-nums text-muted-foreground">{parts.join(" · ")}</span>;
}

const ROW =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left text-sm outline-none transition-colors " +
  "hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 " +
  "data-[state=checked]:border-primary data-[state=checked]:bg-primary/5";

/** A big radio row: the dot, then the label and its details. */
function Choice({ value, className, children }: { value: string; className?: string; children: React.ReactNode }) {
  return (
    <RadioGroup.Item value={value} className={cn(ROW, className)}>
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-input">
        <RadioGroup.Indicator className="size-2 rounded-full bg-primary" />
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">{children}</span>
    </RadioGroup.Item>
  );
}

/**
 * «¿De qué llamada salió esta cita?», asked of a call-center operator after a new booking
 * (docs/specs/call-analytics-handoff-fe.md). One pick for the whole booking, saved on each of its
 * medical appointments. Nothing is preselected, so «Guardar» needs a deliberate choice. It cannot be
 * skipped (owner, 23-dec): no X, no Cancel, Esc and outside clicks do nothing, until a save fails;
 * then Cancel appears so a broken network never traps the person (the BE guesses the source instead).
 */
export function BookingSourceDialog({
  calls,
  appointmentIds,
  patientName,
  centerId,
  onClose,
}: {
  calls: MyCallsToday;
  appointmentIds: readonly string[];
  patientName: string;
  centerId?: string;
  onClose: () => void;
}) {
  const t = useTranslations("callcenter.bookingSource");
  const tRoot = useTranslations();
  // One radio group (one arrow-key path): the options, and the rows of today's calls under «Otra».
  const [value, setValue] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // Set on the first failed save and never cleared: from then on the person may leave without answering.
  const [saveFailed, setSaveFailed] = React.useState(false);
  const shown = sourceOptions(calls);
  const open = otherTodayOpen(value);

  const pick = pickFromValue(value);
  const body = pick ? pickBody(pick, calls) : null;
  const missing = missingFields([
    [t("missingChoice"), value !== null],
    [t("missingCall"), !open || pick !== null],
  ]);

  const { submitting, submit } = useSubmit(
    async () => {
      if (!body) throw new Error(t("missingChoice"));
      setError(null);
      await saveBookingSource(appointmentIds, body, (id, b) => putBookingSource(id, b, centerId));
    },
    {
      onSuccess: onClose,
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
    if (e.key !== "Enter" || e.repeat || !body || submitting) return;
    e.preventDefault();
    void submit();
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      required={!saveFailed}
      missingText={t("chooseToContinue")}
      title={t("title")}
      description={t("patient", { name: patientName })}
      onSubmit={submit}
      submitting={submitting}
      missing={missing}
      notice={error ? <p className="text-sm text-destructive">{error}</p> : undefined}
    >
      <RadioGroup.Root
        value={value ?? ""}
        onValueChange={(v) => {
          setValue(v);
          setError(null);
        }}
        aria-label={t("title")}
        onKeyDown={enterSaves}
        className="space-y-2"
      >
        {shown.current && calls.current && (
          <div className="space-y-1">
            <Choice value="current">
              <span className="font-medium">{t(isJustEndedCall(calls.current) ? "justEnded" : "current")}</span>
              <CurrentText call={calls.current} />
            </Choice>
            {numberPendingShown(calls.current) && (
              <p className="px-4 text-xs text-muted-foreground">{t("numberPendingHint")}</p>
            )}
          </div>
        )}
        {shown.lastReceived && calls.lastReceived && (
          <Choice value="last_received">
            <span className="font-medium">{t("lastReceived")}</span>
            <CallText call={calls.lastReceived} />
          </Choice>
        )}
        {shown.lastMade && calls.lastMade && (
          <Choice value="last_made">
            <span className="font-medium">{t("lastMade")}</span>
            <CallText call={calls.lastMade} />
          </Choice>
        )}
        {shown.otherToday && (
          <Choice value="other_today" className={open ? "border-primary" : undefined}>
            <span className="font-medium">{t("otherToday")}</span>
          </Choice>
        )}
        {open && (
          <div className="ml-7 max-h-64 space-y-1.5 overflow-y-auto">
            {calls.today.map((c) => (
              <Choice key={c.callId} value={callRowValue(c.callId)} className="py-2">
                <CallText call={c} withDirection />
                {c.isPatientNumber && <Badge variant="outline">{t("patientNumber")}</Badge>}
              </Choice>
            ))}
          </div>
        )}
        <Choice value="none">
          <span className="font-medium">{t("none")}</span>
        </Choice>
      </RadioGroup.Root>
    </FormDialog>
  );
}
