"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Loading03Icon,
  Building06Icon,
  UserCircleIcon,
  Call02Icon,
  Stethoscope02Icon,
} from "@hugeicons/core-free-icons";
import { todayPR } from "@/lib/format/fecha";

import {
  createPaciente,
  updatePaciente,
  getConfigAltaPacientes,
  type Paciente,
} from "@/lib/api/pacientes";
import { getMyCentros, type Centro } from "@/lib/api/centers";
import { usePatientDuplicateGuard } from "@/components/clientes/use-patient-duplicate-guard";
import { useRecordOwnerCheck } from "@/components/clientes/use-record-owner-check";
import { PatientSavedDuplicates } from "@/components/clientes/patient-saved-duplicates";
import { PatientDuplicatePanel } from "@/components/clientes/patient-duplicate-panel";
import { MedicoSelectField } from "@/components/clientes/medico-select-field";
import { getActiveCentro, isClinicViewAll, setActiveCentro } from "@/lib/tenant";
import { createClinicReady, formCreateClinic } from "@/lib/create-clinic";
import { ApiError } from "@/lib/api/types";
import { patientFormBlock, patientFormMissing, type PatientFormField } from "@/lib/pacientes/patient-form-missing";
import { useResource } from "@/hooks/use-resource";
import { Field } from "@/components/kit/field";
import { FormSheet } from "@/components/kit/form-sheet";
import { RequiredLegend } from "@/components/kit/required-mark";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { type Sexo, type FormState, ID_TYPES, EMPTY, fromPaciente, toPayload, camposDeError } from "./paciente-form-model";
import { Section, Grid } from "./paciente-form-layout";

// Slide-in create/edit form for a patient. `paciente` null → create mode.
export function PacienteFormSheet({
  open,
  paciente,
  onOpenChange,
  onSaved,
  defaultCentro,
}: {
  open: boolean;
  paciente?: Paciente | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (saved: Paciente) => void;
  /** The center this form was opened FROM (e.g. the appointment being booked), so a brand-new
   * patient lands there instead of the session's active center — those can differ (call-center
   * staff booking in Caguas while their own top bar still reads Bayamón). Only a default: the
   * picker below still lets the person change it. Bug cmr-be-76, 30-nov-2026 (Mario Rivera
   * Geigel, created in Bayamón, booked in Caguas, had to be moved by hand). */
  defaultCentro?: string;
}) {
  const t = useTranslations("patients.form");
  const tc = useTranslations("common");
  const isEdit = !!paciente;

  // Re-initialised on every open and when another patient is loaded.
  const [form, setForm] = useDialogForm<FormState>(() => (paciente ? fromPaciente(paciente) : EMPTY), open, paciente?.id);
  // Campos que el BE rechazó (error.details) → se marcan en rojo (aria-invalid) y se limpian al editarlos.
  // Un guardado que falla en silencio es indistinguible de una pantalla rota. Handoff alta-de-paciente-mostrar-el-error.
  const [errFields, setErrFields] = React.useState<Set<keyof FormState>>(new Set());
  // Validación en línea del email SOLO tras salir del campo (patrón moderno: no acusar mientras
  // se escribe). Es un aviso NO bloqueante — el BE es la autoridad final del formato.
  const [emailTouched, setEmailTouched] = React.useState(false);
  const emailInvalido =
    !!form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  // The center a NEW patient is created in. Writes are tenant-scoped; master /
  // multi-center users have no auto-locked center, so they must choose one.
  const { state: centrosState } = useResource<Centro[]>(() => getMyCentros());
  const centros = centrosState.kind === "ok" ? centrosState.data : [];
  const needsCentro = !isEdit && centros.length > 1;
  const [centroSel, setCentroSel] = React.useState<string>("");
  // Effective center: choice → top bar's → the only one; on «Ambos» empty, the form asks (lib/create-clinic.ts).
  const viewAll = isClinicViewAll();
  const effectiveCentro = formCreateClinic({ picked: centroSel, given: defaultCentro, active: getActiveCentro(), centers: centros.map((c) => c.id), viewAll });
  // Tenant every request of THIS form goes to (edit stays in the patient's center).
  const tenant = isEdit ? (paciente?.clinicId ?? undefined) : effectiveCentro || undefined;

  // Required fields come from the BE per-center config (nothing hardcoded); the BE enforces on save
  // either way. If the config can't load we mark nothing and let the BE answer with `campos`.
  const { state: configState } = useResource(() => getConfigAltaPacientes(tenant), [tenant, open]);
  const requeridos = React.useMemo(() => new Set(configState.kind === "ok" ? configState.data.requiredFields : []), [configState]);
  const req = (campo: keyof FormState) => requeridos.has(campo);

  // Live owner check of a typed record number, plus the 409 race fallback (use-record-owner-check).
  const rec = useRecordOwnerCheck({ open, tenant, record: form.record, ownId: paciente?.id, ownRecord: isEdit ? (paciente?.medicalRecordNumber ?? "") : null });
  const { recordLimpio, dueno, checkingRecord, recordDisponible } = rec;

  // Duplicate guard (cmr-be #857): live look-alikes and the step a 409 asks for (use-patient-duplicate-guard).
  const dup = usePatientDuplicateGuard({ open, tenant, patientId: paciente?.id, payload: toPayload(form) });
  // Hand a patient to the caller and close (the one just saved, or an existing one picked instead).
  function finish(p: Paciente) {
    onSaved(p);
    resetFormState(); // Radix controlled sheets don't fire onOpenChange for programmatic prop changes
    onOpenChange(false);
  }
  const useExisting = async (id: string) => { const e = await dup.loadExisting(id); if (e) finish(e); };

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm({ [k]: v } as Partial<FormState>);
    // Al editar un campo marcado, quitarle la marca de error (ya no es "el que falló").
    setErrFields((prev) => {
      if (!prev.has(k)) return prev;
      const next = new Set(prev);
      next.delete(k);
      return next;
    });
  }

  // The form itself resets on open (useDialogForm); these are cleared on every close.
  function resetFormState() {
    rec.reset();
    dup.reset();
    setEmailTouched(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next && dup.saved) return finish(dup.saved.saved); // already saved: the caller still gets it
    if (!next) resetFormState();
    onOpenChange(next);
  }

  // Only fields this form captures can gate the submit; anything else the center requires is the BE's
  // final word (surfaced via the 400 toast). The clinic counts only where the picker is shown.
  const clinicReady = isEdit || createClinicReady(effectiveCentro, centros.length, viewAll);
  const missingKeys = patientFormMissing({ form, required: [...requeridos], clinicMissing: !clinicReady && needsCentro });
  const label = (k: PatientFormField) => (k === "clinic" ? t("centro") : k === "medicoId" ? t("medico") : t(k));
  // Backstop behind the date input's `max` (a future date can be pasted by hand).
  const today = todayPR();
  const block = patientFormBlock({
    clinicsLoading: !clinicReady && !needsCentro,
    birthDate: form.fechaNacimiento,
    today,
    duplicateRecord: !!dueno,
    checkingRecord,
  });
  // Shown under the field whatever else blocks the save.
  const fechaNacimientoValida = !form.fechaNacimiento || form.fechaNacimiento <= today;
  const blockReason = {
    clinicsLoading: tc("loading"),
    futureBirthDate: t("fechaNacimientoFutura"),
    duplicateRecord: t("recordDuplicadoTitle"),
    checkingRecord: t("checkingRecord"),
  };

  // `guard` = the answer to a duplicate 409: the candidates confirmed («crear igual») or the family link.
  async function save(guard?: { acknowledgedPatientIds?: string[]; familyLinks?: { relatedPatientId: string; relationTypeId: string }[] }): Promise<Paciente> {
    const payload = { ...toPayload(form), ...(guard ?? {}) } as ReturnType<typeof toPayload>;
    if (isEdit) return updatePaciente(paciente!.id, payload, paciente!.clinicId ?? undefined);
    const saved = await createPaciente(payload, effectiveCentro || undefined);
    // Remember the chosen center so follow-up requests (e.g. opening the
    // new patient's detail) stay in the same tenant.
    if (effectiveCentro) setActiveCentro(effectiveCentro);
    return saved;
  }

  const { submitting, submit } = useSubmit(save, {
    successMessage: isEdit ? t("updated") : t("created"),
    // Saved with duplicateWarnings (cmr-be #865): stay open on the notice; «Continuar» hands it over.
    onSuccess: (saved) => (!isEdit && dup.afterSave(saved) ? undefined : finish(saved)),
    onError: (err) => {
      // One of the duplicate guard's three 409s: show its step under the fields; the form stays as typed.
      if (dup.takeError(err)) return true;
      if (rec.takeError(err)) return true;
      if (err instanceof ApiError && err.code === "PACIENTE_CAMPOS_OBLIGATORIOS" && Array.isArray(err.data?.campos)) {
        // Name the fields (a center can require fields this form doesn't show).
        toast.error(t("camposFaltantes", { campos: (err.data.campos as string[]).join(", ") }));
        return true;
      }
      // Mark in red the fields the BE rejected (when the 400 carries them in error.details).
      const campos = camposDeError(err);
      if (campos.length) setErrFields(new Set(campos));
      return false;
    },
  });

  return (
    <FormSheet
      open={open}
      onOpenChange={handleOpenChange}
      size="xl"
      title={isEdit ? t("editTitle") : t("createTitle")}
      description={t("help")}
      onSubmit={() => (dup.saved ? finish(dup.saved.saved) : submit(undefined))}
      submitLabel={dup.saved ? t("continue") : undefined}
      submitting={submitting}
      missing={dup.saved ? [] : missingKeys.map(label)}
      blocked={!dup.saved && !!block}
      reason={!dup.saved && block ? blockReason[block] : null}
      extra={!dup.saved && <RequiredLegend className="text-xs text-muted-foreground sm:mr-auto" />}
    >
      {dup.saved ? (
        <PatientSavedDuplicates savedId={dup.saved.saved.id} centerId={tenant} matches={dup.saved.matches} total={dup.saved.total} onOpenExisting={useExisting} />
      ) : (
      <div className="space-y-6 py-4">
        {needsCentro && (
          <Section title={t("sectionCentro")} icon={Building06Icon}>
            <Field label={t("centro")} required>
              <Select
                value={effectiveCentro || undefined}
                onValueChange={setCentroSel}
              >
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
            </Field>
          </Section>
        )}

        <Section title={t("sectionPersonal")} icon={UserCircleIcon}>
          <Grid>
            <Field label={t("nombres")} required>
              <Input
                value={form.nombres}
                aria-invalid={errFields.has("nombres") || undefined}
                onChange={(e) => set("nombres", e.target.value)}
                autoFocus
              />
            </Field>
            <Field label={t("apellidos")} required={req("apellidos")}>
              <Input
                value={form.apellidos}
                aria-invalid={errFields.has("apellidos") || undefined}
                onChange={(e) => set("apellidos", e.target.value)}
              />
            </Field>
            {/* Tipo ANTES del ID (regla del dueño 30-sep): un número sin su tipo no sirve. */}
            <Field label={t("idType")} required={req("idType")}>
              <Select value={form.idType || undefined} onValueChange={(v) => set("idType", v as FormState["idType"])}>
                <SelectTrigger className="w-full" aria-invalid={errFields.has("idType") || undefined}>
                  <SelectValue placeholder={t("idTypePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {ID_TYPES.map((v) => (
                    <SelectItem key={v} value={v}>{t(`idType_${v}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("docId")} required={req("docId")}>
              <Input
                value={form.docId}
                aria-invalid={errFields.has("docId") || undefined}
                onChange={(e) => set("docId", e.target.value)}
              />
            </Field>
            <Field label={t("sexo")} required={req("sexo")}>
              <Select
                value={form.sexo || undefined}
                onValueChange={(v) => set("sexo", v as Sexo)}
              >
                <SelectTrigger className="w-full" aria-invalid={errFields.has("sexo") || undefined}>
                  <SelectValue placeholder={t("sexoPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="femenino">{t("sexoFemenino")}</SelectItem>
                  <SelectItem value="masculino">{t("sexoMasculino")}</SelectItem>
                  <SelectItem value="otro">{t("sexoOtro")}</SelectItem>
                  <SelectItem value="desconocido">{t("sexoDesconocido")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("fechaNacimiento")} required={req("fechaNacimiento")} error={fechaNacimientoValida ? null : t("fechaNacimientoFutura")}>
              <DatePicker
                value={form.fechaNacimiento} birthDate
                max={todayPR()} onChange={(v) => set("fechaNacimiento", v)}
                clearable={!req("fechaNacimiento")}
                aria-invalid={errFields.has("fechaNacimiento") || !fechaNacimientoValida || undefined} />
            </Field>
            <Field label={t("nacionalidad")} required={req("nacionalidad")}>
              <Input
                value={form.nacionalidad}
                aria-invalid={errFields.has("nacionalidad") || undefined}
                onChange={(e) => set("nacionalidad", e.target.value)}
              />
            </Field>
          </Grid>
        </Section>

        <Section title={t("sectionContact")} icon={Call02Icon}>
          <Grid>
            <Field label={t("telefono")} required={req("telefono")}>
              <Input
                type="tel"
                value={form.telefono}
                aria-invalid={errFields.has("telefono") || undefined}
                onChange={(e) => set("telefono", e.target.value)}
              />
            </Field>
            <Field label={t("whatsapp")} required={req("whatsapp")}>
              <Input
                type="tel"
                value={form.whatsapp}
                aria-invalid={errFields.has("whatsapp") || undefined}
                onChange={(e) => set("whatsapp", e.target.value)}
              />
            </Field>
            <Field
              label={t("email")}
              required={req("email")}
              error={emailTouched && emailInvalido ? t("emailInvalido") : null}
            >
              <Input
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                onBlur={() => setEmailTouched(true)}
                aria-invalid={(emailTouched && emailInvalido) || errFields.has("email") || undefined}
                className={emailTouched && emailInvalido ? "border-destructive" : undefined}
              />
            </Field>
            <Field label={t("zipcode")} required={req("zipcode")}>
              <Input
                value={form.zipcode}
                aria-invalid={errFields.has("zipcode") || undefined}
                onChange={(e) => set("zipcode", e.target.value)}
              />
            </Field>
            <Field label={t("direccion")} className="sm:col-span-2" required={req("direccion")}>
              <Input
                value={form.direccion}
                aria-invalid={errFields.has("direccion") || undefined}
                onChange={(e) => set("direccion", e.target.value)}
              />
            </Field>
          </Grid>
        </Section>

        <PatientDuplicatePanel
          live={dup.live?.matches ?? []}
          liveTotal={dup.live?.total ?? 0}
          conflict={dup.conflict}
          isEdit={isEdit}
          relationTypes={dup.relationTypes}
          busy={submitting}
          onUseExisting={useExisting}
          onCreateAnyway={(ids) => submit({ acknowledgedPatientIds: ids })}
          onSaveAsFamily={(link) => submit({ familyLinks: [link] })}
        />

        <Section title={t("sectionClinical")} icon={Stethoscope02Icon}>
          <Grid>
            <Field label={t("record")} required={req("record")}>
              <div className="relative">
                <Input
                  value={form.record}
                  onChange={(e) => set("record", e.target.value)}
                  aria-invalid={!!dueno || errFields.has("record") || undefined}
                  className={dueno ? "pr-8 border-destructive" : "pr-8"}
                />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center">
                  {checkingRecord ? (
                    <HugeiconsIcon
                      icon={Loading03Icon}
                      strokeWidth={2}
                      className="size-4 animate-spin text-muted-foreground"
                    />
                  ) : recordDisponible ? (
                    <HugeiconsIcon
                      icon={CheckmarkCircle02Icon}
                      strokeWidth={2}
                      className="size-4 text-success"
                    />
                  ) : null}
                </span>
              </div>
            </Field>
            <Field label={t("aseguradora")} required={req("aseguradora")}>
              <Input
                value={form.aseguradora}
                aria-invalid={errFields.has("aseguradora") || undefined}
                onChange={(e) => set("aseguradora", e.target.value)}
              />
            </Field>
            {/* Médico del paciente: asignar / cambiar / quitar. Ya seleccionado el actual; se conserva aunque sea de otro centro. */}
            <Field label={t("medico")} required={req("medicoId")}>
              <MedicoSelectField
                value={form.medicoId}
                onChange={(v) => set("medicoId", v)}
                centro={tenant}
                doctorName={(paciente as unknown as { doctorName?: string })?.doctorName}
                invalid={errFields.has("medicoId")}
              />
            </Field>
          </Grid>
          {dueno && (
            <Alert variant="destructive">
              <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
              <AlertTitle>{t("recordDuplicadoTitle")}</AlertTitle>
              <AlertDescription>
                {t("recordDuplicadoBody", {
                  record: dueno.medicalRecordNumber ?? recordLimpio,
                  nombre: `${dueno.firstName}${dueno.lastName ? ` ${dueno.lastName}` : ""}`,
                  estado: dueno.active
                    ? t("recordDuenoActivo")
                    : t("recordDuenoInactivo"),
                })}
              </AlertDescription>
            </Alert>
          )}
        </Section>
      </div>
      )}
    </FormSheet>
  );
}

