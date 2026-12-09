"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import type { DuplicateCheckResult, DuplicateMatch } from "@/lib/api/patient-duplicates";
import { listRelationTypes, type RelationType } from "@/lib/api/patient-family";
import { toastError } from "@/lib/api/errors";
import { parseDayUTC } from "@/lib/format/fecha";
import { relationText } from "@/lib/patients/family";
import {
  activeRelations,
  isMaskedMatch,
  matchActions,
  matchCenter,
  matchTitle,
  moreCount,
  phoneTail,
  type DuplicateConflict,
  type DuplicateConflictKind,
  type GuardLink,
} from "@/lib/patients/duplicate-guard";
import { useResource } from "@/hooks/use-resource";
import { ErrorState } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// The duplicate guard inside the shared patient form (docs/specs/patient-duplicate-guard-handoff-fe.md):
// the live list while typing, or, after a save answered 409, the step that 409 asks for. Render only;
// the decisions are in lib/patients/duplicate-guard.ts and the state in hooks/use-duplicate-check.ts.

// Value of the «Sin relación» option of an optional relation (never a relation type id: those are uuids).
const NO_RELATION = "none";

const TITLE_KEY = {
  refused: "refused",
  "needs-link": "needs_family_link",
  possible: "possible",
} as const;

const HELP_KEY = {
  refused: "refusedHelp",
  "needs-link": "needsLinkHelp",
  possible: "possibleHelp",
} as const;

export function DuplicateGuardPanel({
  live,
  conflict,
  links,
  onLink,
  onUnlink,
  onAcknowledge,
  acknowledgeDisabled,
  onPick,
}: {
  live: DuplicateCheckResult | null;
  conflict: DuplicateConflict | null;
  links: GuardLink[];
  onLink: (relatedPatientId: string, relationTypeId: string) => void;
  onUnlink: (relatedPatientId: string) => void;
  /** «Es otra persona, guardar»: acknowledge every shown match and save again. */
  onAcknowledge: () => void;
  acknowledgeDisabled: boolean;
  /** «Usar este paciente» (create only): hand the existing patient to the host instead. */
  onPick?: (id: string) => Promise<void>;
}) {
  const t = useTranslations("patients.duplicate");
  if (conflict) {
    return (
      <ConflictStep
        conflict={conflict}
        links={links}
        onLink={onLink}
        onUnlink={onUnlink}
        onAcknowledge={onAcknowledge}
        acknowledgeDisabled={acknowledgeDisabled}
        onPick={onPick}
      />
    );
  }
  if (!live) return null;
  return (
    <div className="space-y-1 rounded-lg border px-4 py-3">
      <p className="text-sm font-semibold text-foreground">{t("liveTitle")}</p>
      <p className="text-xs text-muted-foreground">{t("liveHelp")}</p>
      <MatchList matches={live.matches} total={live.total} code={null} />
    </div>
  );
}

function ConflictStep({
  conflict,
  links,
  onLink,
  onUnlink,
  onAcknowledge,
  acknowledgeDisabled,
  onPick,
}: {
  conflict: DuplicateConflict;
  links: GuardLink[];
  onLink: (relatedPatientId: string, relationTypeId: string) => void;
  onUnlink: (relatedPatientId: string) => void;
  onAcknowledge: () => void;
  acknowledgeDisabled: boolean;
  onPick?: (id: string) => Promise<void>;
}) {
  const t = useTranslations("patients.duplicate");
  const tRoot = useTranslations();
  const [picking, setPicking] = React.useState<string | null>(null);
  const { code, matches } = conflict;
  // The relation catalogue is only needed where a relation can be chosen.
  const wantsRelations =
    code === "needs-link" || (code === "possible" && matches.some((m) => m.rule === "warn-phone"));
  const { state: relState, reload: reloadRelations } = useResource<RelationType[] | null>(
    () => (wantsRelations ? listRelationTypes() : Promise.resolve(null)),
    [wantsRelations],
  );
  const relations = relState.kind === "ok" && relState.data ? activeRelations(relState.data) : [];
  const relationLabel = (r: RelationType) => relationText(r.labelKey, tRoot.has, tRoot) || r.slug;

  async function pick(id: string) {
    if (!onPick) return;
    setPicking(id);
    try {
      await onPick(id);
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setPicking(null);
    }
  }

  return (
    <div className="space-y-3">
      <Alert variant={code === "refused" ? "destructive" : "warning"}>
        <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
        <AlertTitle>{t(TITLE_KEY[code])}</AlertTitle>
        <AlertDescription>{t(HELP_KEY[code])}</AlertDescription>
      </Alert>
      <div className="rounded-lg border px-4 py-1">
        <MatchList
          matches={matches}
          total={conflict.total}
          code={code}
          renderExtra={(m) => {
            const required = m.rule === "needs-family-link";
            const linkable = required || (code === "possible" && m.rule === "warn-phone");
            // A masked relative is named «Paciente de {center}» (the BE accepts the link anyway).
            const person = matchTitle(m, t) || "—";
            return (
              <>
                {matchActions(m, code).use && onPick && (
                  <Button type="button" size="sm" variant="outline" disabled={!!picking} onClick={() => void pick(m.id)}>
                    {t("useThis")}
                  </Button>
                )}
                {linkable && code !== "refused" && (
                  <div className="w-full">
                    <Select
                      // An optional relation can be taken back: a mis-click must not become a real family link.
                      value={links.find((l) => l.relatedPatientId === m.id)?.relationTypeId ?? (required ? undefined : NO_RELATION)}
                      onValueChange={(v) => (v === NO_RELATION ? onUnlink(m.id) : onLink(m.id, v))}
                      disabled={relState.kind !== "ok"}
                    >
                      <SelectTrigger
                        className="w-full sm:w-64"
                        aria-label={`${required ? t("relationLabel") : t("relationOptional")} · ${person}`}
                      >
                        <SelectValue placeholder={required ? t("relationLabel") : t("relationOptional")} />
                      </SelectTrigger>
                      <SelectContent>
                        {!required && <SelectItem value={NO_RELATION}>{t("noRelation")}</SelectItem>}
                        {relations.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {relationLabel(r)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {relState.kind === "fail" && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <ErrorState message={t("relationsFailed")} />
                        <Button type="button" size="sm" variant="outline" onClick={reloadRelations}>
                          {tRoot("common.retry")}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            );
          }}
        />
      </div>
      {code === "possible" && (
        <Button type="button" variant="outline" disabled={acknowledgeDisabled} onClick={onAcknowledge}>
          {t("otherPerson")}
        </Button>
      )}
    </div>
  );
}

function MatchList({
  matches,
  total,
  code,
  renderExtra,
}: {
  matches: DuplicateMatch[];
  total: number;
  /** The 409 step being shown, or null for the live list. */
  code: DuplicateConflictKind | null;
  renderExtra?: (m: DuplicateMatch) => React.ReactNode;
}) {
  const t = useTranslations("patients.duplicate");
  const format = useFormatter();
  const more = moreCount(total, matches.length);
  return (
    <ul className="divide-y">
      {matches.map((m) => {
        // Names as stored: no re-casing (owner rule, CLAUDE.md rule 10). A masked match (another center
        // the user cannot read) is «Paciente de {center} · …1234», with no record or birth date line.
        const masked = isMaskedMatch(m);
        const name = matchTitle(m, t);
        const center = matchCenter(m, t);
        const actions = matchActions(m, code);
        const born = parseDayUTC(m.dateOfBirth);
        const phone = phoneTail(m.phoneLast4);
        return (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm tabular-nums">{name || <span className="text-muted-foreground">—</span>}</p>
              {!masked && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {[
                    center,
                    m.medicalRecordNumber ? t("record", { record: m.medicalRecordNumber }) : t("noRecord"),
                    born ? t("born", { date: format.dateTime(born, "dayMonthYear") }) : null,
                    phone ? t("phone", { phone }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <StatusBadge kind="duplicateRule" value={m.rule} />
            {actions.open && (
              <Button type="button" size="sm" variant="ghost" asChild>
                <a href={`/patients/${m.id}`} target="_blank" rel="noopener noreferrer">
                  {t("openRecord")}
                </a>
              </Button>
            )}
            {actions.otherCenterHelp && (
              <p className="w-full text-xs text-muted-foreground">{t("otherCenterHelp", { center: center ?? "" })}</p>
            )}
            {renderExtra?.(m)}
          </li>
        );
      })}
      {more > 0 && <li className="py-2 text-xs text-muted-foreground tabular-nums">{t("more", { count: more })}</li>}
    </ul>
  );
}
