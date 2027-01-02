"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import type { CallbackRequest } from "@/lib/api/callback-requests";
import type { Paciente } from "@/lib/api/pacientes";
import { missingFields } from "@/lib/forms/missing";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { PacienteSelect } from "@/components/citas/paciente-select";

/** Looks the caller up by the number they promised a callback to; picking the patient opens the booking with them. */
export function CallbackRequestBookDialog({
  item,
  onClose,
}: {
  /** `id` is set when it comes from a callback request (then it can be closed after booking). */
  item: Pick<CallbackRequest, "number"> & { id?: string };
  onClose: () => void;
}) {
  const t = useTranslations("callbackRequests.book");
  const router = useRouter();
  const [patient, setPatient] = React.useState<Paciente | null>(null);

  const missing = missingFields([[t("patient"), !!patient]]);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={t("title")}
      description={t("hint")}
      missing={missing}
      submitting={false}
      submitLabel={t("submit")}
      onSubmit={() => {
        if (!patient) return;
        const qs = new URLSearchParams({ patient: patient.id, ...(item.id ? { callback: item.id } : {}) });
        router.push(`/scheduling/appointments?${qs.toString()}`);
      }}
    >
      <Field label={t("patient")} required htmlFor="cb-book-patient">
        <PacienteSelect id="cb-book-patient" value={patient} onChange={setPatient} initialQuery={item.number} />
      </Field>
    </FormDialog>
  );
}
