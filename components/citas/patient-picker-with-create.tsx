"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Can } from "@/components/kit/can";
import { PacienteSelect } from "@/components/citas/paciente-select";
import { PacienteFormSheet } from "@/components/clientes/paciente-form-sheet";
import type { Paciente } from "@/lib/api/pacientes";
import { patientCenterName } from "@/lib/pacientes/center-scope";
import { useClinicFilter } from "@/hooks/use-clinic-filter";

// Patient search plus a «New patient» button: the sheet opens over the booking dialog, so saving a
// new patient selects it (through the same `onChange` as a search pick) and nothing else is lost.
// With several readable centers each result shows its center (the Pacientes «Centro» column's source).
export function PatientPickerWithCreate({
  id,
  value,
  onChange,
  centerIds,
  acrossCenters,
  defaultCentro,
}: {
  id?: string;
  value: Paciente | null;
  onChange: (p: Paciente | null) => void;
  centerIds?: string[];
  /** Without `centerIds`: search every center where the person reads patients (the booking then
   * offers to move or merge one from another center, components/agenda/use-book-across-centers.tsx). */
  acrossCenters?: boolean;
  /** The center a brand-new patient should default to (the appointment being booked), passed
   * straight through to PacienteFormSheet. See its own doc for why this can differ from the
   * session's active center. */
  defaultCentro?: string;
}) {
  const t = useTranslations("appointmentsBooking.whosCalling");
  const [newOpen, setNewOpen] = React.useState(false);
  const clinics = useClinicFilter("pacientes.read");
  const readable = React.useMemo(() => clinics.centers.map((c) => c.id), [clinics.centers]);
  const searchIn = centerIds ?? (acrossCenters && readable.length > 0 ? readable : undefined);

  return (
    <div className="flex flex-col gap-2">
      <PacienteSelect
        id={id}
        value={value}
        onChange={onChange}
        centerIds={searchIn}
        centerOf={clinics.multiClinic ? (p) => patientCenterName(p, clinics.nameOf) : undefined}
      />
      {!value && (
        <Can permiso="pacientes.create">
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setNewOpen(true)}>
            <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" />
            {t("newPatient")}
          </Button>
        </Can>
      )}
      {/* Mounted only while open: the sheet reads the user's centers and settings when it mounts. */}
      {newOpen && (
        <Can permiso="pacientes.create">
          <PacienteFormSheet
            open
            onOpenChange={setNewOpen}
            defaultCentro={defaultCentro}
            onSaved={(saved) => {
              setNewOpen(false);
              onChange(saved);
            }}
          />
        </Can>
      )}
    </div>
  );
}
