"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { listAppointmentTypes, createAppointmentType, updateAppointmentType, type TipoCita } from "@/lib/api/citas";
import {
  appointmentTypeBody,
  appointmentTypeToForm,
  durationValid,
  normalizeSlug,
  type AppointmentTypeForm,
} from "@/lib/agenda/appointment-type-form";
import { toastError } from "@/lib/api/errors";
import { missingFields } from "@/lib/forms/missing";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { Panel, RecordTable, Th, Td, EmptyState, LoadingPanel, ErrorState } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

// The appointment-type catalog (GET/POST/PUT /appointments/types), with the «Cuenta como consulta
// médica» switch the call center's «consultas agendadas» reads (cmr-be #925,
// citas-de-consulta-por-operadora-handoff-fe.md §Configuración). Global, not per center.
export function AppointmentTypesPanel() {
  const t = useTranslations("appointmentTypes");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const { can } = useCan();
  const canCreate = can("appointments.create");
  const canUpdate = can("appointments.update");

  const { state, reload } = useResource<TipoCita[]>(() => listAppointmentTypes(true), []);
  const rows = state.kind === "ok" ? [...state.data].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)) : [];

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TipoCita | null>(null);

  function toggle(row: TipoCita, patch: { isMedicalConsultation?: boolean; active?: boolean }) {
    updateAppointmentType(row.id, patch)
      .then(() => reload())
      .catch((e) => toastError(e, tRoot));
  }

  return (
    <Panel
      title={t("title")}
      description={t("help")}
      actions={
        canCreate && (
          <Button size="sm" variant="outline" onClick={() => { setEditing(null); setOpen(true); }}>
            <HugeiconsIcon icon={Add01Icon} className="size-4" />
            {t("new")}
          </Button>
        )
      }
    >
      {state.kind === "loading" && <LoadingPanel rows={3} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" && rows.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
      {state.kind === "ok" && rows.length > 0 && (
        <RecordTable
          head={
            <>
              <Th>{t("col.name")}</Th>
              <Th>{t("col.slug")}</Th>
              <Th right>{t("col.duration")}</Th>
              <Th>{t("col.requiresDoctor")}</Th>
              <Th right>{t("col.medicalConsultation")}</Th>
              <Th right>{t("col.active")}</Th>
              <Th />
            </>
          }
        >
          {rows.map((r) => (
            <tr key={r.id} className={r.active ? undefined : "text-muted-foreground"}>
              <Td>
                <span className="flex items-center gap-2">
                  <span aria-hidden className="size-3 shrink-0 rounded-sm border" style={{ backgroundColor: r.color }} />
                  {r.name}
                </span>
              </Td>
              <Td className="font-mono text-xs">{r.slug}</Td>
              <Td className="text-right tabular-nums">{t("minutes", { n: r.durationMinutes })}</Td>
              <Td>{r.requiresDoctor ? tc("yes") : tc("no")}</Td>
              <Td className="text-right">
                <Switch
                  checked={r.isMedicalConsultation}
                  disabled={!canUpdate}
                  onCheckedChange={(v) => toggle(r, { isMedicalConsultation: v })}
                  aria-label={`${t("col.medicalConsultation")}: ${r.name}`}
                />
              </Td>
              <Td className="text-right">
                <Switch
                  checked={r.active}
                  disabled={!canUpdate}
                  onCheckedChange={(v) => toggle(r, { active: v })}
                  aria-label={`${t("col.active")}: ${r.name}`}
                />
              </Td>
              <Td className="text-right">
                {canUpdate && (
                  <Button variant="ghost" size="sm" onClick={() => { setEditing(r); setOpen(true); }}>
                    <HugeiconsIcon icon={PencilEdit02Icon} className="size-4" />
                    {tc("edit")}
                  </Button>
                )}
              </Td>
            </tr>
          ))}
        </RecordTable>
      )}
      <AppointmentTypeDialog open={open} type={editing} onOpenChange={setOpen} onSaved={reload} />
    </Panel>
  );
}

function AppointmentTypeDialog({
  open,
  type,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  type: TipoCita | null;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("appointmentTypes");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const isEdit = !!type;
  const [form, update] = useDialogForm<AppointmentTypeForm>(() => appointmentTypeToForm(type), open, type?.id);
  function set<K extends keyof AppointmentTypeForm>(k: K, v: AppointmentTypeForm[K]) {
    update({ [k]: v } as Partial<AppointmentTypeForm>);
  }

  const missing = missingFields([
    [t("field.name"), form.name.trim().length > 0],
    [t("field.slug"), isEdit || form.slug.trim().length > 0],
    [t("field.duration"), form.duration.trim().length > 0],
  ]);
  const reason = form.duration.trim() && !durationValid(form.duration) ? t("field.durationInvalid") : undefined;

  const { submitting, submit } = useSubmit(
    async () => {
      if (reason) throw new Error(reason);
      const body = appointmentTypeBody(form, isEdit);
      if (isEdit && type) {
        await updateAppointmentType(type.id, body);
        toast.success(t("updated"));
      } else {
        await createAppointmentType(body);
        toast.success(t("created"));
      }
    },
    {
      onSuccess: () => {
        onOpenChange(false);
        onSaved();
      },
      onError: (err) => {
        toastError(err, tRoot);
        return true;
      },
    },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEdit ? t("editTitle") : t("newTitle")}
      onSubmit={submit}
      submitLabel={tc("save")}
      submitting={submitting}
      missing={missing}
      reason={reason}
    >
      <Field label={t("field.name")} htmlFor="appt-type-name" required>
        <Input id="appt-type-name" value={form.name} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <Field label={t("field.slug")} htmlFor="appt-type-slug" required={!isEdit} hint={isEdit ? t("field.slugLocked") : undefined}>
        <Input
          id="appt-type-slug"
          value={form.slug}
          onChange={(e) => set("slug", normalizeSlug(e.target.value))}
          disabled={isEdit}
          className="font-mono"
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label={t("field.duration")} htmlFor="appt-type-duration" required error={reason}>
          <Input id="appt-type-duration" inputMode="numeric" value={form.duration} onChange={(e) => set("duration", e.target.value.replace(/[^\d]/g, ""))} />
        </Field>
        <Field label={t("field.code")} htmlFor="appt-type-code" hint={t("field.codeHint")}>
          <Input id="appt-type-code" value={form.code} onChange={(e) => set("code", e.target.value)} />
        </Field>
        <Field label={t("field.color")} htmlFor="appt-type-color">
          <Input id="appt-type-color" type="color" value={form.color} onChange={(e) => set("color", e.target.value)} className="h-9 p-1" />
        </Field>
      </div>
      <SwitchRow id="appt-type-doctor" label={t("field.requiresDoctor")} checked={form.requiresDoctor} onChange={(v) => set("requiresDoctor", v)} />
      <SwitchRow
        id="appt-type-medical"
        label={t("field.medicalConsultation")}
        hint={t("field.medicalConsultationHint")}
        checked={form.isMedicalConsultation}
        onChange={(v) => set("isMedicalConsultation", v)}
      />
      {isEdit && <SwitchRow id="appt-type-active" label={t("field.active")} checked={form.active} onChange={(v) => set("active", v)} />}
    </FormDialog>
  );
}

function SwitchRow({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2 shadow-xs">
      <label htmlFor={id} className="space-y-0.5">
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
