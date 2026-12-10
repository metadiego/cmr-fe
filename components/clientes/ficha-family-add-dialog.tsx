"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { addFamilyLink, type RelationType } from "@/lib/api/patient-family";
import { apiErrorLabel } from "@/lib/api/errors";
import { missingFields } from "@/lib/forms/missing";
import { relationText } from "@/lib/patients/family";
import type { Paciente } from "@/lib/api/pacientes";
import { useCan } from "@/hooks/use-can";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { PacienteSelect } from "@/components/citas/paciente-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// «Añadir familiar»: the existing patient search + the relation of THIS patient to the other one.
// PATIENT_FAMILY_LINK_INVALID (and any other refusal) shows inside the dialog, which stays open.
// The search covers every center the person can read: the BE links a patient of any readable center.
export function FichaFamilyAddDialog({
  open,
  onOpenChange,
  patientId,
  relations,
  relationsFailed,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  patientId: string;
  relations: RelationType[];
  relationsFailed: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("patients.family");
  const tRoot = useTranslations();
  const { can } = useCan();
  const [f, set] = useDialogForm(() => ({ other: null as Paciente | null, relation: "", error: null as string | null }), open, patientId);

  const saving = useSubmit(
    () => addFamilyLink(patientId, { relatedPatientId: f.other!.id, relationTypeId: f.relation }),
    {
      successMessage: t("added"),
      onSuccess: () => {
        onOpenChange(false);
        onDone();
      },
      onError: (err) => {
        set({ error: apiErrorLabel(err, tRoot) });
        return true;
      },
    },
  );
  const missing = missingFields([
    [t("person"), !!f.other],
    [t("relationName"), !!f.relation],
  ]);
  const label = (r: RelationType) => relationText(r.labelKey, tRoot.has, tRoot) || r.slug;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={t("addTitle")}
      description={t("addDescription")}
      onSubmit={() => {
        set({ error: null });
        return saving.submit();
      }}
      submitting={saving.submitting}
      missing={missing}
      reason={relationsFailed ? t("relationsFailed") : null}
    >
      <Field label={t("person")} htmlFor="family-person" required>
        <PacienteSelect id="family-person" value={f.other} onChange={(p) => set({ other: p })} excludeId={patientId} />
      </Field>
      <Field label={t("relation")} htmlFor="family-relation" required hint={t("relationHint")}>
        <Select value={f.relation} onValueChange={(v) => set({ relation: v })}>
          <SelectTrigger id="family-relation" className="w-full">
            <SelectValue placeholder={t("chooseRelation")} />
          </SelectTrigger>
          <SelectContent>
            {relations.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {label(r)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {can("patients.config") && (
        <Link href="/configuration/relation-types" className="text-xs text-primary underline-offset-4 hover:underline">
          {t("catalogue")}
        </Link>
      )}
      {f.error && (
        <Alert variant="destructive">
          <AlertDescription>{f.error}</AlertDescription>
        </Alert>
      )}
    </FormDialog>
  );
}
