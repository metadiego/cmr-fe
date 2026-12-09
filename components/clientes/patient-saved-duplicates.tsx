"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";

import type { DuplicateMatch } from "@/lib/api/patient-duplicates";
import { matchName } from "@/lib/pacientes/duplicate-guard";
import { parseDayUTC } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { AddFamilyLinkDialog } from "@/components/clientes/ficha-familia";

// After a save that went through with a duplicate warning (cmr-be #865: the software keeps going on its
// own): the patient IS saved; this says who they may duplicate, with «Abrir este paciente» (use that one
// instead) and, for a look-alike sharing the phone, «Familiar de» (links the new patient to them).
export function PatientSavedDuplicates({
  savedId,
  centerId,
  matches,
  total,
  onOpenExisting,
}: {
  savedId: string;
  centerId?: string;
  matches: DuplicateMatch[];
  total: number;
  onOpenExisting: (id: string) => void;
}) {
  const t = useTranslations("patients.duplicate");
  const format = useFormatter();
  const [familyOf, setFamilyOf] = React.useState<DuplicateMatch | null>(null);
  const [linked, setLinked] = React.useState<string[]>([]);
  const born = (v: string | null) => {
    const d = parseDayUTC(v);
    return d ? format.dateTime(d, "dayMonthYear") : null;
  };
  return (
    <div className="space-y-4 py-4">
      <div className="flex items-start gap-2 rounded-xl border border-success bg-success p-4 text-sm text-success-foreground">
        <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="mt-0.5 size-4 shrink-0" />
        <span>{t("savedNotice")}</span>
      </div>
      <p className="text-sm">{t("savedMaybe")}</p>
      <ul className="space-y-1.5">
        {matches.map((m) => (
          <li
            key={m.id}
            className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-card px-3 py-2 text-sm", m.rule === "same-person" && "border-warning bg-warning/10")}
          >
            {m.rule === "same-person" && <span className="w-full text-xs font-medium text-warning-foreground">{t("samePerson")}</span>}
            <span className="font-medium">{matchName(m)}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {[m.medicalRecordNumber ? t("record", { n: m.medicalRecordNumber }) : t("noRecord"), born(m.dateOfBirth), m.phoneLast4 ? t("phoneLast4", { n: m.phoneLast4 }) : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <span className="ml-auto flex gap-2">
              {m.rule === "needs-family-link" && (
                linked.includes(m.id) ? (
                  <span className="text-xs text-muted-foreground">{t("linked")}</span>
                ) : (
                  <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => setFamilyOf(m)}>{t("familyOf")}</Button>
                )
              )}
              <Button type="button" variant={m.rule === "same-person" ? "default" : "outline"} size="sm" className="h-7" onClick={() => onOpenExisting(m.id)}>{t("openExisting")}</Button>
            </span>
          </li>
        ))}
      </ul>
      {total > matches.length && <p className="text-xs text-muted-foreground">{t("more", { n: total - matches.length })}</p>}
      <AddFamilyLinkDialog
        open={!!familyOf}
        onOpenChange={(v) => !v && setFamilyOf(null)}
        patientId={savedId}
        centerId={centerId}
        candidates={familyOf ? [{ id: familyOf.id, label: matchName(familyOf) }] : undefined}
        onSaved={() => {
          if (familyOf) setLinked((l) => [...l, familyOf.id]);
          setFamilyOf(null);
        }}
      />
    </div>
  );
}
