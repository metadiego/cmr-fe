"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";

import { listVialesAbiertos } from "@/lib/api/inventario";
import { currentPatientVial } from "@/lib/frontdesk/patient-vial";
import { useResource } from "@/hooks/use-resource";
import { useCanInCenter } from "@/hooks/use-can-in-center";
import { Button } from "@/components/ui/button";
import { PatientVialNewDialog } from "@/components/frontdesk/patient-vial-new-dialog";

// "Vial de <paciente>" (one vial per patient, cmr-be #903/904, docs/specs/one-vial-per-patient.md): the
// row's own label for the ONE vial a oneVialPerPatient service opened in this patient's name, plus the
// explicit "Abrir vial nuevo" action (inventory.adjust only) when theirs is finished, broken or expired.
// `refreshKey` changes when the row does (attended, dose edited), same pattern as VialRemnantChips.
export function PatientVialLabel({
  patientId,
  productId,
  unit,
  centro,
  refreshKey,
}: {
  patientId: string;
  productId?: string | null;
  unit?: string | null;
  centro?: string;
  refreshKey?: string;
}) {
  const t = useTranslations("frontdesk.patientVial");
  const canAdjust = !!useCanInCenter("inventory.adjust", centro);
  const [opening, setOpening] = React.useState(false);
  const res = useResource(
    () => (productId ? listVialesAbiertos(productId, centro) : Promise.resolve([])),
    [productId, centro, refreshKey],
  );
  if (res.state.kind !== "ok" || !productId) return null;
  const vial = currentPatientVial(res.state.data, patientId);
  const u = unit ? ` ${unit}` : "";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {!vial ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {t("none")}
        </span>
      ) : vial.status === "agotado" ? (
        <span className="rounded-full bg-warning px-2 py-0.5 text-[11px] font-medium text-warning-foreground">
          {t("exhausted", { number: vial.number ?? "—" })}
        </span>
      ) : (
        <span className="rounded-full bg-info px-2 py-0.5 text-[11px] font-medium text-info-foreground tabular-nums">
          {t("label", { number: vial.number ?? "—", remaining: `${vial.remanente ?? 0}${u}` })}
        </span>
      )}
      {vial && canAdjust && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-5"
          title={t("openNew")}
          aria-label={t("openNew")}
          onClick={() => setOpening(true)}
        >
          <HugeiconsIcon icon={Add01Icon} className="size-3.5" />
        </Button>
      )}
      <PatientVialNewDialog
        target={opening && vial ? { patientId, productId, warehouseId: vial.warehouseId } : null}
        tenant={centro}
        onClose={() => setOpening(false)}
        onDone={() => {
          setOpening(false);
          res.reload();
        }}
      />
    </span>
  );
}
