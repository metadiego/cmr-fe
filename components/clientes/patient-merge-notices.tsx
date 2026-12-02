"use client";

import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import type { PatientMergeBlocking } from "@/lib/api/patient-merge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";

// The two merge notices shared by «Merge with…» (patient-merge-dialog.tsx) and the booking's
// "patient from another center" dialog (components/agenda/patient-other-center-dialog.tsx).

/** What blocks a merge, each item translated by its labelKey (else the BE message, else the code). */
export function MergeBlockingAlert({ blocking }: { blocking: PatientMergeBlocking[] }) {
  const tRoot = useTranslations();
  if (blocking.length === 0) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription className="space-y-0.5">
        {blocking.map((b, i) => (
          <p key={i} className="flex items-start gap-1.5">
            <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" />
            <span>{b.labelKey && tRoot.has(b.labelKey) ? tRoot(b.labelKey) : (b.message ?? b.code)}</span>
          </p>
        ))}
      </AlertDescription>
    </Alert>
  );
}

/** The merge changes past-period people counts: the warning and its required acknowledgement. */
export function PastReportsAccept({
  months,
  checked,
  onCheckedChange,
}: {
  months: string[];
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  const t = useTranslations("patients.merge");
  return (
    <Alert variant="warning">
      <AlertDescription className="space-y-2">
        <p>{t("changesPastReportsWarning", { months: months.join(", ") })}</p>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={checked} onCheckedChange={(v) => onCheckedChange(v === true)} />
          {t("acceptPastReportImpact")}
        </label>
      </AlertDescription>
    </Alert>
  );
}
