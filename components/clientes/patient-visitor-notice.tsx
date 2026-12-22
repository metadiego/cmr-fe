"use client";

import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import { getPaciente, type Paciente } from "@/lib/api/pacientes";
import { visitorNotice } from "@/lib/pacientes/visitor";
import { useResource } from "@/hooks/use-resource";
import { Alert, AlertDescription } from "@/components/ui/alert";

// A patient whose record is another center's but who has an appointment here (cmr-be,
// paciente-visitante-alerta-handoff-fe.md): a persistent amber notice, never a block or an error.
export function PatientVisitorNotice({ patient }: { patient: Pick<Paciente, "visitor" | "clinicName" | "medicalRecordNumber"> | null | undefined }) {
  const t = useTranslations("patients.visitor");
  const v = visitorNotice(patient);
  if (!v) return null;
  return (
    <Alert variant="warning">
      <AlertDescription className="flex items-start gap-1.5">
        <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" />
        <span>{t("notice", v)}</span>
      </AlertDescription>
    </Alert>
  );
}

/** Same notice for screens that only hold the patient's id (the patient desk): reads the record. A
 *  failed read shows nothing — the notice is information, never a gate. */
export function PatientVisitorNoticeById({ patientId, centerId }: { patientId: string; centerId?: string }) {
  const { state } = useResource(() => getPaciente(patientId, centerId), [patientId, centerId]);
  return <PatientVisitorNotice patient={state.kind === "ok" ? state.data : null} />;
}
