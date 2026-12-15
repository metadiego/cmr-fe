"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";

import {
  getPublicSelfCheckInIdentifier,
  lookupSelfCheckIn,
  markSelfCheckInArrival,
  type SelfCheckInArriveResult,
  type SelfCheckInIdentifier,
  type SelfCheckInPatient,
} from "@/lib/api/self-check-in";
import { apiErrorLabel } from "@/lib/api/errors";
import { selfCheckInSummaryKind } from "@/lib/self-check-in/items-summary";
import { canSubmitIdentifierQuery, identifierQueryParam } from "@/lib/self-check-in/identifier-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/kit/phone-input";
import { Skeleton } from "@/components/ui/skeleton";

type Step =
  | { kind: "search" }
  | { kind: "pick"; results: SelfCheckInPatient[] }
  | { kind: "today"; patient: SelfCheckInPatient }
  | { kind: "done"; result: SelfCheckInArriveResult };

type IdentifierState = { kind: "loading" } | { kind: "ok"; identifier: SelfCheckInIdentifier } | { kind: "fail"; error: unknown };

// The public self check-in page (cmr-be #798, handoff .personal/handoff-autoregistro-qr-diario.md
// §FE.2): the patient scans the front desk's printed QR on their OWN phone, no login at all. Three
// steps — search, pick themselves if the search found more than one (a shared household phone or a
// repeated record), confirm "Llegué" — then a plain thank-you. `c`/`t` ride every call (the QR's own
// identity), never a session: lib/api/self-check-in.ts's public* functions carry no auth header by
// design. Record or phone, per center (owner, 13-dic-2026) — replaces the 01-dic phone-only decision
// («los pacientes no saben su récord»): GET public/identifier says which one that center's QR asks for.
export function CheckInFlow({ c, t }: { c: string; t: string }) {
  const tr = useTranslations("selfCheckIn");
  const tRoot = useTranslations();
  const [idState, setIdState] = React.useState<IdentifierState>({ kind: "loading" });
  const [step, setStep] = React.useState<Step>({ kind: "search" });
  const [query, setQuery] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    getPublicSelfCheckInIdentifier(c, t)
      .then((res) => {
        if (active) setIdState({ kind: "ok", identifier: res.identifier });
      })
      .catch((err) => {
        if (active) setIdState({ kind: "fail", error: err });
      });
    return () => {
      active = false;
    };
  }, [c, t]);

  const isRecord = idState.kind === "ok" && idState.identifier === "record";
  const canSubmit = idState.kind === "ok" && canSubmitIdentifierQuery(idState.identifier, query);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (idState.kind !== "ok" || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const results = await lookupSelfCheckIn(c, t, identifierQueryParam(idState.identifier, query));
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

  if (idState.kind === "loading") {
    return (
      <div className="mx-auto w-full max-w-sm space-y-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  if (idState.kind === "fail") {
    return (
      <div className="mx-auto w-full max-w-sm">
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-base text-destructive">
          {apiErrorLabel(idState.error, tRoot)}
        </p>
      </div>
    );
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
              {isRecord ? tr("recordLabel") : tr("searchLabel")}
            </Label>
            {isRecord ? (
              <Input
                id="ci-query"
                autoFocus
                inputMode="numeric"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("recordPlaceholder")}
                className="h-16 text-xl tracking-wide"
              />
            ) : (
              <PhoneInput
                id="ci-query"
                autoFocus
                value={query}
                onValueChange={setQuery}
                placeholder={tr("searchPlaceholder")}
                className="h-16 text-xl tracking-wide"
              />
            )}
          </div>
          <Button type="submit" size="lg" className="h-14 w-full text-lg" disabled={busy || !canSubmit}>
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
