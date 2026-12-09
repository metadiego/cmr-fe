"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import type { DuplicateMatch } from "@/lib/api/patient-duplicates";
import { matchName } from "@/lib/pacientes/duplicate-guard";
import { parseDayUTC } from "@/lib/format/fecha";
import { Button } from "@/components/ui/button";

// What the duplicate guard finds while typing (cmr-be #857), under the patient form's fields: a quiet list of
// look-alikes, each with «Abrir / agendar este paciente» (use it instead of creating one). Saving never
// blocks (cmr-be #866): what remains after a save is the notice in patient-saved-duplicates.tsx.
export function PatientDuplicatePanel({
  live,
  liveTotal,
  isEdit,
  busy,
  onUseExisting,
}: {
  live: DuplicateMatch[];
  liveTotal: number;
  isEdit: boolean;
  busy: boolean;
  onUseExisting: (id: string) => void;
}) {
  const t = useTranslations("patients.duplicate");
  const format = useFormatter();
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
