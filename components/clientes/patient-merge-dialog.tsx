"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { GitMergeIcon, Alert02Icon } from "@hugeicons/core-free-icons";

import { buscarPaciente, type PacienteBusqueda } from "@/lib/api/facturas";
import {
  simulatePatientMerge,
  mergePatients,
  getPossibleDuplicates,
  type PatientMergePlan,
  type PatientMergeSubject,
  type PatientMergeCandidate,
} from "@/lib/api/patient-merge";
import { patientMergeBlock, patientMergeMissing, type PatientMergeState } from "@/lib/pacientes/patient-merge-missing";
import { identityAnswersMoving, joinWithAnd, recordLabel } from "@/lib/pacientes/patient-merge-words";
import { parseDayUTC } from "@/lib/format/fecha";
import { phoneTail } from "@/lib/patients/duplicate-guard";
import { useResource } from "@/hooks/use-resource";
import { toastError } from "@/lib/api/errors";
import { Field, FormDialog } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/kit/search-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";

type Current = { id: string; name: string; record: string | null };
/** The other record, from either source (a suggested candidate or the manual search fallback). */
type Other = { id: string; name: string; record: string | null };

const nombre = (p: PacienteBusqueda) => (p.displayName || `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim()) || "—";
const subjectName = (p: { firstName: string | null; lastName: string | null }) => `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() || "—";

// «Fusionar con…» (BE #883, handoff fusion-simple-de-pacientes): un diálogo de un solo paso. Al abrir,
// se piden los posibles duplicados (GET .../possible-duplicates) y se muestran como tarjetas de
// comparación, con la razón del parecido en palabras y cuál ficha debería quedarse (`suggestedKeep`).
// Si no hay sugerencias, o la persona no está entre ellas, la búsqueda manual sigue disponible. El plan
// simulado (`simulatePatientMerge`) se muestra en palabras, nunca como tabla técnica.
export function PatientMergeButton({ current, centerId, onMerged }: { current: Current; centerId?: string; onMerged: (targetId: string) => void }) {
  const t = useTranslations("patients.merge");
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <HugeiconsIcon icon={GitMergeIcon} className="size-4" />
        {t("action")}
      </Button>
      {open && <PatientMergeDialog open={open} onOpenChange={setOpen} current={current} centerId={centerId} onMerged={onMerged} />}
    </>
  );
}

function PatientMergeDialog({
  open,
  onOpenChange,
  current,
  centerId,
  onMerged,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  current: Current;
  centerId?: string;
  onMerged: (targetId: string) => void;
}) {
  const t = useTranslations("patients.merge");
  const tRoot = useTranslations();
  const router = useRouter();

  // Suggested duplicates, fetched once as soon as the dialog opens.
  const dupRes = useResource(() => getPossibleDuplicates(current.id, centerId), [current.id, centerId]);
  const candidates: PatientMergeCandidate[] = dupRes.state.kind === "ok" ? dupRes.state.data.candidates : [];
  const subject: PatientMergeSubject | null = dupRes.state.kind === "ok" ? dupRes.state.data.patient : null;

  // Manual search: the original flow, kept as a fallback (handoff point 6) — shown right away when
  // there are no suggestions, or reachable with a link when the real duplicate isn't among them.
  const [manualMode, setManualMode] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => {
    const h = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(h);
  }, [q]);
  const term = debounced.trim();
  const searchRes = useResource<PacienteBusqueda[]>(
    () => (term.length >= 2 ? buscarPaciente(term, centerId) : Promise.resolve([])),
    [term, centerId],
  );
  const results = (term.length >= 2 && searchRes.state.kind === "ok" ? searchRes.state.data : []).filter((p) => p.id !== current.id);

  const [other, setOther] = React.useState<Other | null>(null);
  const [suggestedKeepId, setSuggestedKeepId] = React.useState<string | null>(null);
  const [currentIsTarget, setCurrentIsTarget] = React.useState(true);

  function pickCandidate(c: PatientMergeCandidate) {
    setOther({ id: c.id, name: subjectName(c), record: c.medicalRecordNumber });
    setSuggestedKeepId(c.suggestedKeep);
  }
  function pickSearchResult(p: PacienteBusqueda) {
    setOther({ id: p.id, name: nombre(p), record: p.medicalRecordNumber ?? null });
    setSuggestedKeepId(null);
  }

  // Preload the suggestion only the first time a record is picked (render-time, not a synchronous
  // effect): the BE's `suggestedKeep` wins when it came from a candidate card; the manual fallback
  // keeps the old heuristic (whoever has a record number stays). Either way it can still be flipped
  // with the button below.
  const [seenOtherId, setSeenOtherId] = React.useState<string | null>(null);
  if ((other?.id ?? null) !== seenOtherId) {
    setSeenOtherId(other?.id ?? null);
    if (other) {
      setCurrentIsTarget(suggestedKeepId ? suggestedKeepId === current.id : !!current.record || !other.record);
    }
  }

  const targetId = other ? (currentIsTarget ? current.id : other.id) : null;
  const duplicateId = other ? (currentIsTarget ? other.id : current.id) : null;
  const pairKey = targetId && duplicateId ? `${duplicateId}>${targetId}` : null;

  const [plan, setPlan] = React.useState<PatientMergePlan | null>(null);
  const [simBusy, setSimBusy] = React.useState(false);
  // Same pattern: the reset (plan=null, busy=true/false) is adjusted at render when the pair changes;
  // the effect only fires the real fetch and writes the result from its async callbacks.
  const [seenPairKey, setSeenPairKey] = React.useState<string | null>(null);
  const [acceptPast, setAcceptPast] = React.useState(false);
  if (pairKey !== seenPairKey) {
    setSeenPairKey(pairKey);
    setAcceptPast(false); // a past-impact acknowledgement belongs to one pair and direction
    setPlan(null);
    setSimBusy(!!pairKey);
  }
  React.useEffect(() => {
    if (!pairKey || !targetId || !duplicateId) return;
    let active = true;
    simulatePatientMerge(duplicateId, targetId, centerId)
      .then((p) => active && setPlan(p))
      .catch((err) => {
        if (!active) return;
        setPlan(null);
        toastError(err, tRoot);
      })
      .finally(() => active && setSimBusy(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairKey, centerId]);

  const [reason, setReason] = React.useState("");

  const blocked = (plan?.blocking.length ?? 0) > 0;
  const needsPastAccept = !!plan?.pastReports.changesPastPatientCounts;
  const check: PatientMergeState = {
    hasOther: !!other,
    simulating: simBusy,
    hasPlan: !!plan,
    planBlocked: blocked,
    needsPastAccept,
    acceptPast,
    reason,
  };
  const missingLabel = { otherRecord: t("otherRecord"), acceptPastImpact: t("acceptPastReportImpact"), reason: t("reason") };
  const block = patientMergeBlock(check);
  const blockReason = { simulating: tRoot("common.loading"), simulationFailed: t("simulationFailed"), mergeBlocked: t("blockedReason") };

  const { submitting, submit } = useSubmit(
    async () => {
      // Unreachable while the button is enabled; throwing keeps a save from "succeeding" without merging.
      if (!duplicateId || !targetId) throw new Error(t("otherRecord"));
      await mergePatients(duplicateId, targetId, { reason: reason.trim(), ...(needsPastAccept ? { acceptPastReportImpact: true } : {}) }, centerId);
      return targetId;
    },
    {
      successMessage: t("mergedOk"),
      onSuccess: (target) => {
        onOpenChange(false);
        onMerged(target);
        if (target !== current.id) router.push(`/patients/${target}`);
      },
    },
  );

  // Plain-language pieces of the simulated plan: no technical table, no raw (table, rows) pairs.
  const tableLabel = (table: string) => (tRoot.has(`patients.merge.table.${table}`) ? t(`table.${table}`) : table);
  const movesParts = plan ? plan.moves.map((m) => `${m.rows} ${tableLabel(m.table)}`) : [];
  const targetRecordLabel = plan ? recordLabel(plan.target) : "";
  const movesSentence = plan
    ? movesParts.length > 0
      ? t("movesSentence", { items: joinWithAnd(movesParts, t("and")), target: targetRecordLabel })
      : t("noRows", { target: targetRecordLabel })
    : null;
  const answers = identityAnswersMoving(plan?.identityAnswers);
  const portfolioResult = plan?.portfolioOwner?.result ?? null;
  const portfolioSentence = plan?.portfolioOwner
    ? portfolioResult
      ? t("portfolioWith", { owner: portfolioResult.name })
      : t("portfolioNone")
    : null;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={t("title")}
      description={t("hint")}
      onSubmit={() => submit()}
      submitLabel={t("merge")}
      submittingLabel={tRoot("common.loading")}
      submitting={submitting}
      missing={patientMergeMissing(check).map((k) => missingLabel[k])}
      blocked={!!block}
      reason={block ? blockReason[block] : null}
    >
      {!other ? (
        <div className="space-y-3">
          {!manualMode && (
            <>
              {dupRes.state.kind === "loading" ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{t("findingDuplicates")}</p>
              ) : candidates.length === 0 ? (
                <p className="py-2 text-center text-sm text-muted-foreground">{t("noDuplicatesFound")}</p>
              ) : (
                <>
                  <SubjectSummary t={t} patient={subject} fallback={current} />
                  <p className="text-sm font-medium">{t("isSamePerson")}</p>
                  <ul className="max-h-80 space-y-2 overflow-y-auto">
                    {candidates.map((c) => (
                      <CandidateCard key={c.id} candidate={c} onPick={() => pickCandidate(c)} />
                    ))}
                  </ul>
                </>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={() => setManualMode(true)}>
                {t("searchManually")}
              </Button>
            </>
          )}
          {manualMode && (
            <div className="space-y-2">
              {candidates.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setManualMode(false)}>
                  {t("backToSuggestions")}
                </Button>
              )}
              <SearchInput autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} />
              {term.length < 2 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{t("searchHint")}</p>
              ) : searchRes.state.kind === "loading" ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{tRoot("common.loading")}</p>
              ) : results.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">{tRoot("common.empty")}</p>
              ) : (
                <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => pickSearchResult(p)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                        <span className="truncate">{nombre(p)}</span>
                        {p.medicalRecordNumber && <span className="shrink-0 text-xs text-muted-foreground">#{p.medicalRecordNumber}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm">
            <span>{t("whichIsGood")}</span>
            <Button type="button" size="sm" variant={currentIsTarget ? "default" : "outline"} onClick={() => setCurrentIsTarget(true)}>
              {current.name}{current.record ? ` #${current.record}` : ""}
            </Button>
            <Button type="button" size="sm" variant={!currentIsTarget ? "default" : "outline"} onClick={() => setCurrentIsTarget(false)}>
              {other.name}{other.record ? ` #${other.record}` : ""}
            </Button>
            <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => setOther(null)}>{tRoot("common.cancel")}</Button>
          </div>

          {simBusy ? (
            <p className="py-4 text-center text-sm text-muted-foreground">{tRoot("common.loading")}</p>
          ) : plan ? (
            <>
              <p className="text-sm">{movesSentence}</p>
              {portfolioSentence && <p className="text-sm">{portfolioSentence}</p>}
              {answers && <p className="text-sm">{t("identityAnswers", answers)}</p>}

              {plan.collisions.length > 0 && (
                <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {plan.collisions.map((c, i) => (
                    <li key={i}>{tRoot.has(`patients.merge.policy.${c.policy}`) ? t(`policy.${c.policy}`) : c.policy}</li>
                  ))}
                </ul>
              )}

              {blocked && (
                <Alert variant="destructive">
                  <AlertDescription className="space-y-0.5">
                    {plan.blocking.map((b, i) => (
                      <p key={i} className="flex items-start gap-1.5">
                        <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" />
                        <span>{b.labelKey && tRoot.has(b.labelKey) ? tRoot(b.labelKey) : (b.message ?? b.code)}</span>
                      </p>
                    ))}
                  </AlertDescription>
                </Alert>
              )}

              {!blocked && needsPastAccept && (
                <Alert variant="warning">
                  <AlertDescription className="space-y-2">
                    <p>{t("changesPastReportsWarning", { months: plan.pastReports.sharedMonths.join(", ") })}</p>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox checked={acceptPast} onCheckedChange={(v) => setAcceptPast(v === true)} />
                      {t("acceptPastReportImpact")}
                    </label>
                  </AlertDescription>
                </Alert>
              )}

              {!blocked && (
                <Field label={t("reason")} required>
                  {/* Enter must not submit: the merge is irreversible, so it only runs from the explicit button. */}
                  <Input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                    placeholder={t("reasonPlaceholder")}
                  />
                </Field>
              )}
            </>
          ) : null}
        </div>
      )}
    </FormDialog>
  );
}

/** The line of facts shown once, above the candidate cards: who we are comparing everyone else to. */
function SubjectSummary({
  t,
  patient,
  fallback,
}: {
  t: ReturnType<typeof useTranslations>;
  patient: PatientMergeSubject | null;
  fallback: Current;
}) {
  const format = useFormatter();
  const name = patient ? subjectName(patient) : fallback.name;
  const record = patient ? patient.medicalRecordNumber : fallback.record;
  const born = patient ? parseDayUTC(patient.dateOfBirth) : null;
  const phone = patient ? phoneTail(patient.phoneLast4) : null;
  return (
    <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm">
      <p className="text-xs font-medium text-muted-foreground">{t("thisRecord")}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{name}</p>
        {patient?.centerName && <span className="text-xs text-muted-foreground">{patient.centerName}</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        {[
          record ? t("record", { record }) : t("noRecord"),
          born ? t("born", { date: format.dateTime(born, "dayMonthYear") }) : t("noBirthDate"),
          phone ? t("phone", { phone }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {patient && (
        <p className="text-xs text-muted-foreground">
          {[
            t("appointmentsCount", { n: patient.appointments }),
            t("invoicesCount", { n: patient.invoices }),
            patient.portfolioOwner ? t("portfolio", { name: patient.portfolioOwner.name }) : t("noPortfolio"),
          ].join(" · ")}
        </p>
      )}
    </div>
  );
}

/** One suggested duplicate: its facts, why it matched, and a button to pick it as "the other record". */
function CandidateCard({ candidate, onPick }: { candidate: PatientMergeCandidate; onPick: () => void }) {
  const t = useTranslations("patients.merge");
  const format = useFormatter();
  const born = parseDayUTC(candidate.dateOfBirth);
  const phone = phoneTail(candidate.phoneLast4);
  return (
    <li>
      <button type="button" onClick={onPick} className="w-full space-y-1.5 rounded-lg border bg-card px-4 py-3 text-left text-sm hover:bg-muted/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{subjectName(candidate)}</span>
          {candidate.centerName && <span className="text-xs text-muted-foreground">{candidate.centerName}</span>}
        </div>
        <p className="text-xs text-muted-foreground">
          {[
            candidate.medicalRecordNumber ? t("record", { record: candidate.medicalRecordNumber }) : t("noRecord"),
            born ? t("born", { date: format.dateTime(born, "dayMonthYear") }) : t("noBirthDate"),
            phone ? t("phone", { phone }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="text-xs text-muted-foreground">
          {[
            t("appointmentsCount", { n: candidate.appointments }),
            t("invoicesCount", { n: candidate.invoices }),
            candidate.portfolioOwner ? t("portfolio", { name: candidate.portfolioOwner.name }) : t("noPortfolio"),
          ].join(" · ")}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {candidate.reasons.map((r) => (
            <span key={r} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {t(`matchReason.${r}`)}
            </span>
          ))}
        </div>
      </button>
    </li>
  );
}
