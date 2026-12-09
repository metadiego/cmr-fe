"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import type { DuplicateMatch, RelationType } from "@/lib/api/patient-duplicates";
import { matchName, type DuplicateConflict } from "@/lib/pacientes/duplicate-guard";
import { parseDayUTC } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// What the duplicate guard found (cmr-be #857), under the patient form's fields. While typing: a quiet list
// of look-alikes, each with «Abrir / agendar este paciente» (use it instead of creating one). After a save
// answered 409: the step that 409 asks for — refused (open the existing one), possible («No es ninguno de
// estos, crear igual»), or needs a family link (pick the relative and the relation, then save linked).
export function PatientDuplicatePanel({
  live,
  liveTotal,
  conflict,
  isEdit,
  relationTypes,
  busy,
  onUseExisting,
  onCreateAnyway,
  onSaveAsFamily,
}: {
  live: DuplicateMatch[];
  liveTotal: number;
  conflict: DuplicateConflict | null;
  isEdit: boolean;
  relationTypes: RelationType[];
  busy: boolean;
  onUseExisting: (id: string) => void;
  onCreateAnyway: (ids: string[]) => void;
  onSaveAsFamily: (link: { relatedPatientId: string; relationTypeId: string }) => void;
}) {
  const t = useTranslations("patients.duplicate");
  const tRoot = useTranslations();
  const format = useFormatter();
  const [relative, setRelative] = React.useState("");
  const [relation, setRelation] = React.useState("");

  const label = (k: string) => (tRoot.has(k) ? tRoot(k) : k);
  const born = (v: string | null) => {
    const d = parseDayUTC(v);
    return d ? format.dateTime(d, "dayMonthYear") : null;
  };
  const row = (m: DuplicateMatch, extra?: React.ReactNode) => (
    <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-card px-3 py-2 text-sm">
      {extra}
      <span className="font-medium">{matchName(m)}</span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {[m.medicalRecordNumber ? t("record", { n: m.medicalRecordNumber }) : t("noRecord"), born(m.dateOfBirth), m.phoneLast4 ? t("phoneLast4", { n: m.phoneLast4 }) : null]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {!isEdit && (
        <Button type="button" variant="outline" size="sm" className="ml-auto h-7" onClick={() => onUseExisting(m.id)} disabled={busy}>
          {t("useExisting")}
        </Button>
      )}
    </li>
  );

  if (conflict) {
    const refused = conflict.kind === "refused";
    const more = conflict.total - conflict.matches.length;
    return (
      <div className={cn("space-y-3 rounded-xl border p-4", refused ? "border-destructive/40 bg-destructive/5" : "border-warning bg-warning/40")} role="alert">
        <div className="flex items-start gap-2 text-sm font-medium">
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className={cn("mt-0.5 size-4 shrink-0", refused ? "text-destructive" : "text-warning-foreground")} />
          <span>{label(conflict.labelKey)}</span>
        </div>
        {conflict.kind === "family" ? (
          <>
            <p className="text-sm text-muted-foreground">{t("familyHelp")}</p>
            <ul className="space-y-1.5" role="radiogroup" aria-label={t("familyOf")}>
              {conflict.matches.map((m) =>
                row(
                  m,
                  <input
                    type="radio"
                    name="dup-relative"
                    aria-label={matchName(m)}
                    checked={relative === m.id}
                    onChange={() => setRelative(m.id)}
                  />,
                ),
              )}
            </ul>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">{t("relation")}</span>
                <Select value={relation} onValueChange={setRelation}>
                  <SelectTrigger className="h-9 w-[220px]"><SelectValue placeholder={t("relationPlaceholder")} /></SelectTrigger>
                  <SelectContent>
                    {relationTypes.filter((r) => r.active).map((r) => <SelectItem key={r.id} value={r.id}>{label(r.labelKey)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <Button
                type="button"
                size="sm"
                className="h-9"
                disabled={busy || !relative || !relation}
                onClick={() => onSaveAsFamily({ relatedPatientId: relative, relationTypeId: relation })}
              >
                {t("saveAsFamily")}
              </Button>
              {(!relative || !relation) && <span className="pb-2 text-xs text-muted-foreground">{t("familyMissing")}</span>}
            </div>
          </>
        ) : (
          <ul className="space-y-1.5">{conflict.matches.map((m) => row(m))}</ul>
        )}
        {more > 0 && <p className="text-xs text-muted-foreground">{t("more", { n: more })}</p>}
        {conflict.kind === "possible" && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onCreateAnyway(conflict.matches.map((m) => m.id))}>
            {isEdit ? t("saveAnyway") : t("createAnyway")}
          </Button>
        )}
      </div>
    );
  }

  if (live.length === 0) return null;
  const more = liveTotal - live.length;
  return (
    <div className="space-y-2 rounded-xl border border-info/50 bg-info/30 p-4" aria-live="polite">
      <p className="text-sm font-medium">{t("liveTitle")}</p>
      <ul className="space-y-1.5">{live.map((m) => row(m))}</ul>
      {more > 0 && <p className="text-xs text-muted-foreground">{t("more", { n: more })}</p>}
    </div>
  );
}
