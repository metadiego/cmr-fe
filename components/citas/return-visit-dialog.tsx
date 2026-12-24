"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { getCita, getTiposCita, listCitas, type Cita, type TipoCita } from "@/lib/api/citas";
import { getPaciente, type Paciente } from "@/lib/api/pacientes";
import { listStaffByFunction, type Personal } from "@/lib/api/personal";
import { toastError } from "@/lib/api/errors";
import { todayPR } from "@/lib/format/fecha";
import { returnVisitPlan } from "@/lib/agenda/return-visit";
import { useCan } from "@/hooks/use-can";
import { CitaModal } from "@/components/agenda/cita-modal";

type Loaded = {
  visit: Cita;
  moving: Cita | null;
  followUp: TipoCita;
  types: TipoCita[];
  doctors: Personal[];
  patient: Paciente;
};

/**
 * Books (or changes) the patient's return from a consultation row: the same appointment dialog as
 * everywhere else, with the return shortcuts and a REQUIRED time. An appointment without a time gets no
 * SMS reminder; the two quick forms this replaces never asked for one.
 */
export function ReturnVisitDialog({
  visitId,
  patientId,
  centroId,
  date,
  onClose,
  onSaved,
}: {
  /** The appointment of the row on screen. */
  visitId: string;
  patientId: string;
  centroId?: string;
  /** A day to start on (YYYY-MM-DD); without it the day is asked. */
  date?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const t = useTranslations("nextAppointment");
  const tRoot = useTranslations();
  const { can } = useCan();
  const canCreate = can("citas.create");
  const canUpdate = can("citas.update");
  const [data, setData] = React.useState<Loaded | null>(null);
  // Read through a ref: the loader runs once per open, not on every render of the board.
  const close = React.useRef(onClose);
  React.useEffect(() => {
    close.current = onClose;
  });

  React.useEffect(() => {
    let active = true;
    (async () => {
      const visit = await getCita(visitId);
      const [list, types, doctors, patient] = await Promise.all([
        listCitas({ patientId, from: String(visit.date).slice(0, 10) }, centroId),
        getTiposCita(),
        listStaffByFunction("doctor", centroId),
        getPaciente(patientId, centroId),
      ]);
      if (!active) return;
      const plan = returnVisitPlan(visit, list.items ?? [], todayPR());
      if (plan.kind === "visitOpen") {
        toast.info(t("visitOpen"));
        return close.current();
      }
      // Owner's rule (04-nov-2026): every appointment booked or moved from here is a FOLLOW-UP.
      const followUp = types.find((x) => x.slug === "seguimiento");
      if (!followUp || !(plan.kind === "move" ? canUpdate : canCreate)) {
        toast.error(t("notAllowed"));
        return close.current();
      }
      setData({ visit, moving: plan.kind === "move" ? plan.appointment : null, followUp, types, doctors, patient });
    })().catch((err) => {
      if (!active) return;
      toastError(err, tRoot);
      close.current();
    });
    return () => {
      active = false;
    };
  }, [visitId, patientId, centroId, canCreate, canUpdate, t, tRoot]);

  if (!data) return null;
  const { visit, moving } = data;
  const source = moving?.doctorId ? moving : visit;
  return (
    <CitaModal
      open
      fecha={moving ? String(moving.date).slice(0, 10) : (date ?? "")}
      pacienteInicial={data.patient}
      centroId={centroId}
      tipoCitaIdInicial={data.followUp.id}
      tipos={data.types}
      medicos={data.doctors}
      canal="frontdesk"
      confirmedInitial
      returnVisit={{
        moving,
        doctor: source.doctorId ? { id: source.doctorId, name: source.doctorName || source.doctorId } : null,
      }}
      onOpenChange={(o) => !o && onClose()}
      onSaved={() => onSaved?.()}
    />
  );
}
