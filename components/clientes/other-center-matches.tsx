"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import type { DuplicateMatch } from "@/lib/api/patient-duplicates";
import { simulateCenterTransfer, transferToCenter } from "@/lib/api/patient-center-transfer";
import { toastError } from "@/lib/api/errors";
import { elsewhereLine } from "@/lib/patients/duplicate-guard";
import { transferOutcome } from "@/lib/transfers/transfer-outcome";
import { useConfirm } from "@/components/kit/confirm-host";
import { Button } from "@/components/ui/button";

// Owner, 22-dic-2026 (coincidencia-en-otro-centro-aviso-no-bloqueo.md): the same person already has a
// record in another location. One amber line per match, never a block; «Traer de {center}» simulates
// the move to this center (to say the record it arrives with), confirms, moves it and hands the
// patient of THIS center to the host.
export function OtherCenterMatches({
  matches,
  centerId,
  onBrought,
}: {
  matches: readonly DuplicateMatch[];
  /** The center being written (the destination). */
  centerId: string | undefined;
  onBrought: (patientId: string) => Promise<void>;
}) {
  const t = useTranslations("patients.duplicate.elsewhere");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const [busy, setBusy] = React.useState<string | null>(null);
  if (!matches.length) return null;

  async function bring(m: DuplicateMatch) {
    if (!centerId) return;
    const v = elsewhereLine(m, t("anotherCenter"));
    setBusy(m.id);
    try {
      const sim = await simulateCenterTransfer(m.id, { centerId });
      const record = sim.chart.medicalRecordNumber;
      const ok = await confirm({
        title: t("confirmTitle", { center: v.center }),
        description: record ? t("confirmBodyRecord", { record }) : t("confirmBody"),
        confirmLabel: t("bring", { center: v.center }),
      });
      if (!ok) return;
      const res = await transferToCenter(m.id, { centerId });
      if (transferOutcome(res.status ? [res.status] : [], res.warnings ?? []) !== "applied" || !res.chart.id) {
        toast.warning(t("pending"));
        return;
      }
      toast.success(t("brought", { record: res.chart.record ?? res.chart.medicalRecordNumber ?? "" }));
      await onBrought(res.chart.id);
    } catch (e) {
      toastError(e, tRoot);
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="space-y-2">
      {matches.map((m) => {
        const v = elsewhereLine(m, t("anotherCenter"));
        return (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warning/40 bg-warning px-3 py-2 text-sm text-warning-foreground">
            <HugeiconsIcon icon={Alert02Icon} className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              {t(v.record ? "lineRecord" : "line", { center: v.center, phone: v.phone, record: v.record })}
            </span>
            {centerId && (
              <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={() => void bring(m)}>
                {busy === m.id ? tRoot("common.loading") : t("bring", { center: v.center })}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
