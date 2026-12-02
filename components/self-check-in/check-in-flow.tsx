"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";

import {
  lookupSelfCheckIn,
  markSelfCheckInArrival,
  type SelfCheckInArriveResult,
  type SelfCheckInPatient,
} from "@/lib/api/self-check-in";
import { apiErrorLabel } from "@/lib/api/errors";
import { selfCheckInSummaryKind } from "@/lib/self-check-in/items-summary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Step =
  | { kind: "search" }
  | { kind: "pick"; results: SelfCheckInPatient[] }
  | { kind: "today"; patient: SelfCheckInPatient }
  | { kind: "done"; result: SelfCheckInArriveResult };

// The public self check-in page (cmr-be #798, handoff .personal/handoff-autoregistro-qr-diario.md
// §FE.2): the patient scans the front desk's printed QR on their OWN phone, no login at all. Three
// steps — search by phone, pick themselves if the search found more than one (a shared household
// phone), confirm "Llegué" — then a plain thank-you. `c`/`t` ride every call (the QR's own identity),
// never a session: lib/api/self-check-in.ts's public* functions carry no auth header by design.
// Phone-only, not record (owner, 01-dic-2026: «los pacientes no saben su récord») — the BE matches
// against ANY phone on the patient, verified live with the owner's own number.
export function CheckInFlow({ c, t }: { c: string; t: string }) {
  const tr = useTranslations("selfCheckIn");
  const tRoot = useTranslations();
  const [step, setStep] = React.useState<Step>({ kind: "search" });
  const [query, setQuery] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const phone = query.replace(/\D/g, "");
    if (!phone) return;
    setBusy(true);
    setError(null);
    try {
      const results = await lookupSelfCheckIn(c, t, { phone });
      if (results.length === 0) setError(tr("noResults"));
      else if (results.length === 1) setStep({ kind: "today", patient: results[0] });
      else setStep({ kind: "pick", results });
    } catch (err) {
      setError(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  async function arrive(patient: SelfCheckInPatient) {
    setBusy(true);
    setError(null);
    try {
      const result = await markSelfCheckInArrival(c, t, patient.patientId);
      setStep({ kind: "done", result });
    } catch (err) {
      setError(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep({ kind: "search" });
    setQuery("");
    setError(null);
  }

  return (
    <div className="mx-auto w-full max-w-sm space-y-5">
      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-base text-destructive">
          {error}
        </p>
      )}

      {step.kind === "search" && (
        <form onSubmit={search} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ci-query" className="text-base">
              {tr("searchLabel")}
            </Label>
            <Input
              id="ci-query"
              type="tel"
              inputMode="tel"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("searchPlaceholder")}
              className="h-16 text-xl tracking-wide"
            />
          </div>
          <Button type="submit" size="lg" className="h-14 w-full text-lg" disabled={busy || query.replace(/\D/g, "").length < 7}>
            {busy ? tRoot("common.loading") : tr("searchButton")}
          </Button>
        </form>
      )}

      {step.kind === "pick" && (
        <div className="space-y-3">
          <p className="text-base font-medium">{tr("pickTitle")}</p>
          {step.results.map((p) => (
            <button
              key={p.patientId}
              type="button"
              onClick={() => setStep({ kind: "today", patient: p })}
              className="w-full rounded-lg border bg-card px-4 py-4 text-left text-lg font-medium shadow-xs hover:bg-muted/50"
            >
              {p.name}
            </button>
          ))}
          <button type="button" onClick={reset} className="text-sm text-muted-foreground underline underline-offset-2">
            {tr("backToSearch")}
          </button>
        </div>
      )}

      {step.kind === "today" && (
        <div className="space-y-4">
          <p className="text-lg font-semibold">{step.patient.name}</p>
          {(() => {
            const kind = selfCheckInSummaryKind(step.patient.items);
            if (!kind)
              return (
                <p className="rounded-md border border-dashed px-4 py-6 text-center text-base text-muted-foreground">
                  {tr("nothingToday")}
                </p>
              );
            return (
              <>
                <p className="rounded-lg border bg-card px-4 py-4 text-center text-base font-medium shadow-xs">
                  {tr(kind === "both" ? "summaryBoth" : kind === "medical" ? "summaryMedical" : "summaryService")}
                </p>
                <Button size="lg" className="h-14 w-full text-lg" onClick={() => arrive(step.patient)} disabled={busy}>
                  {busy ? tRoot("common.loading") : tr("arriveButton")}
                </Button>
              </>
            );
          })()}
          <button type="button" onClick={reset} className="text-sm text-muted-foreground underline underline-offset-2">
            {tr("backToSearch")}
          </button>
        </div>
      )}

      {step.kind === "done" && (
        <div className="space-y-4 text-center">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} className="mx-auto size-14 text-success" />
          <p className="text-xl font-semibold">{doneMessage(step.result, tr)}</p>
          <button type="button" onClick={reset} className="text-sm text-muted-foreground underline underline-offset-2">
            {tr("backToSearch")}
          </button>
        </div>
      )}
    </div>
  );
}

// «Al tocar Llegué»: already-here keeps its own message; otherwise the same three-way
// medical/service/both split as the "today" summary, from the SAME arrive() response's items —
// never the patient's name (owner, 01-dic-2026: keep it to which kind of thing they're now present
// for, not re-stating who they are).
function doneMessage(result: SelfCheckInArriveResult, tr: (key: string) => string): string {
  if (result.alreadyHere) return tr("alreadyHere");
  const kind = selfCheckInSummaryKind(result.items);
  return tr(kind === "both" ? "arrivedBoth" : kind === "service" ? "arrivedService" : "arrivedMedical");
}
