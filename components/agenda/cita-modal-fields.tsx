"use client";

import { useTranslations } from "next-intl";

import type { CitaConflicto, TipoCita } from "@/lib/api/citas";
import type { Personal } from "@/lib/api/personal";
import { Field } from "@/components/kit/form-dialog";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { Badge } from "@/components/ui/badge";
import type { EstadoTablero } from "@/lib/api/tablero";
import type { StagedRow } from "@/lib/lifecycle/stage-groups";
import { statusBadge, statusOptions } from "@/lib/agenda/status-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StaffSelectItems } from "@/components/kit/staff-options";

// Centinela "Sin médico" para que el Select nunca quede en vacío (Radix no admite value="").
const NONE_MEDICO = "__sin_medico__";

// The doctor and status fields of CitaModal, split out to keep that file under the 600-line ceiling
// (eslint.config.mjs) once the VISIT_IN_PROGRESS/APPOINTMENT_DATE_IN_PAST handling landed next to it.
export function DoctorField({
  medicoId,
  onChange,
  medicoRequired,
  medicos,
  saved,
  fileDoctorNotListed,
}: {
  medicoId: string;
  onChange: (id: string) => void;
  medicoRequired: boolean;
  medicos: Personal[];
  /** The appointment's saved doctor and the name it carries: shown even when not among `medicos`. */
  saved: { value: string; label: string } | null;
  /** New appointment: the patient's file doctor is not an active option (not preselected); their name. */
  fileDoctorNotListed: string | null;
}) {
  const t = useTranslations("agenda.modal");
  return (
    <Field
      label={t("doctor")}
      required={medicoRequired}
      hint={fileDoctorNotListed && !medicoId ? t("fileDoctorInactive", { name: fileDoctorNotListed }) : undefined}
    >
      <Select value={medicoId || NONE_MEDICO} onValueChange={(v) => onChange(v === NONE_MEDICO ? "" : v)}>
        <SelectTrigger className="w-full" aria-label={t("doctor")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE_MEDICO}>{t("noDoctor")}</SelectItem>
          <StaffSelectItems
            items={medicos}
            value={(m) => m.id}
            label={(m) => [m.name, m.lastName].filter(Boolean).join(" ")}
            afterOtherItems
            current={saved}
          />
        </SelectContent>
      </Select>
    </Field>
  );
}

// The status of the appointment: on edit, its stage label as a badge; on create, whether it is born
// confirmed (a boolean, `confirmed` on the create door). Labels from lifecycle.label.medical.*, colours
// from the consultation board's catalogue (lib/agenda/status-field.ts).
export function StatusField({
  isEdit,
  statuses,
  cita,
  confirmed,
  canConfirm = true,
  onChange,
}: {
  isEdit: boolean;
  /** The consultation board's statuses (colours). */
  statuses: EstadoTablero[];
  /** Edit: the appointment. */
  cita: StagedRow | null;
  /** Create: born confirmed. */
  confirmed: boolean;
  /** Create: false when appointments.confirm is known missing in this clinic (no toggle: born booked). */
  canConfirm?: boolean;
  onChange: (confirmed: boolean) => void;
}) {
  const t = useTranslations("agenda.modal");
  const tRoot = useTranslations();
  const badge = statusBadge(statuses, isEdit ? cita : null);
  return (
    <Field label={t("status")}>
      {isEdit || !canConfirm ? (
        <div className="flex h-9 items-center">
          <Badge
            variant="secondary"
            style={badge.color ? { backgroundColor: `${badge.color}20`, color: badge.color } : undefined}
          >
            {badge.labelKey ? tRoot(badge.labelKey) : t("statusScheduled")}
          </Badge>
        </div>
      ) : (
        <SegmentedControl
          ariaLabel={t("status")}
          value={confirmed ? "confirmed" : "booked"}
          onChange={(v) => onChange(v === "confirmed")}
          options={statusOptions(statuses).map((o) => ({ value: o.value, label: tRoot(o.labelKey), dot: o.dot }))}
        />
      )}
    </Field>
  );
}

/** The appointment type, with its catalogue colour. */
export function TypeField({
  tipos,
  value,
  onChange,
  disabled,
}: {
  tipos: TipoCita[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("agenda.modal");
  return (
    <Field label={t("type")} required>
      <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={t("typePlaceholder")} />
        </SelectTrigger>
        <SelectContent>
          {tipos.map((x) => (
            <SelectItem key={x.id} value={x.id}>
              <span className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: x.color }} />
                {x.name}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** The doctor's other appointments this one overlaps: a second «Guardar» books anyway. */
export function OverlapNotice({ conflicts }: { conflicts: CitaConflicto[] }) {
  const t = useTranslations("agenda.modal");
  return (
    <div className="rounded-md border border-warning/40 bg-warning px-3 py-2 text-sm">
      <p className="font-medium text-warning-foreground">{t("overlapWarn")}</p>
      <ul className="mt-1 text-xs text-muted-foreground">
        {conflicts.map((c) => (
          <li key={c.appointmentId}>· {c.time}–{c.endTime}</li>
        ))}
      </ul>
    </div>
  );
}

/** Several clinics on create: which one books (a toggle up to three, else a list). */
export function ClinicField({
  centros,
  value,
  onChange,
}: {
  centros: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("agenda.modal");
  return (
    <Field label={t("centro")} required>
      {centros.length <= 3 ? (
        <SegmentedControl
          ariaLabel={t("centro")}
          options={centros.map((c) => ({ value: c.id, label: c.name }))}
          value={value}
          onChange={onChange}
        />
      ) : (
        <Select value={value || undefined} onValueChange={onChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={t("centroPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {centros.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}

/**
 * The footer's line: what «Guardar» books. The day and hour in bold (or «Elige una hora» while none is
 * chosen, never a preset hour nobody picked), then the type, doctor and clinic.
 */
export function BookingFooterSummary({ when, rest }: { when: string | null; rest: string }) {
  const t = useTranslations("agenda.modal");
  return (
    <div data-footer-summary="" className="min-w-0 sm:order-first sm:flex-1 sm:basis-48">
      <p className={when ? "truncate text-sm font-semibold tabular-nums" : "truncate text-sm text-muted-foreground"}>
        {when ?? t("pickTime")}
      </p>
      {rest && <p className="truncate text-xs text-muted-foreground">{rest}</p>}
    </div>
  );
}
