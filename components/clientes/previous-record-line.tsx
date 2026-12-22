"use client";

import { useTranslations } from "next-intl";

import type { PreviousRecordRaw } from "@/lib/api/pacientes";
import { previousRecordsOf } from "@/lib/patients/previous-records";
import { cn } from "@/lib/utils";

// «Récord anterior: 57672 (traslado de centro)» under the record number (cmr-be #947): the chart got a
// new number because the destination already used its record; the old one stays searchable. Nothing
// when the chart never changed number. `compact` for a table cell.
export function PreviousRecordLine({ patient, compact }: { patient: { previousRecords?: PreviousRecordRaw[] }; compact?: boolean }) {
  const t = useTranslations("patients.previousRecord");
  const rows = previousRecordsOf(patient);
  if (rows.length === 0) return null;
  const text = rows
    .map((r) => {
      const reason = r.reason ? (t.has(`reason.${r.reason}`) ? t(`reason.${r.reason}`) : r.reason) : null;
      return reason ? `${r.record} (${reason})` : r.record;
    })
    .join(", ");
  return (
    <p className={cn("text-muted-foreground tabular-nums", compact ? "text-xs" : "mt-0.5 text-sm")}>
      {t("label", { records: text })}
    </p>
  );
}
