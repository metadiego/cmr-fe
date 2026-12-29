"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  createServicio,
  updateServicio,
  updateServicioPorClave,
  type Servicio,
  type CreateServicioPayload,
  type UpdateServicioPorClavePayload,
} from "@/lib/api/servicios";
import type { Centro } from "@/lib/api/centers";
import { apiErrorLabel } from "@/lib/api/errors";
import { colorToSave, payloadBulkDirty, startStepOf } from "@/lib/servicios/bulk-diff";
import { ColorField, Toggle, GrupoSelect, StartStepField, PrimaryPackageRuleSelect, SessionUnitSelect, IncludesServiceSelect } from "@/components/servicios/servicio-form-fields";
import { FormSheet } from "@/components/kit/form-sheet";
import { Field } from "@/components/kit/field";
import { useConfirm } from "@/components/kit/confirm-host";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { missingFields } from "@/lib/forms/missing";
import { Input } from "@/components/ui/input";
import { ProductoPicker } from "@/components/inventario/producto-picker";
import type { FilaServicio } from "@/components/servicios/servicios-admin";

// Dialog de alta/edición de un servicio (pestaña de frontdesk) — extraído de servicios-admin.tsx
// (que vivía sobre su propio límite de líneas: "Incluye el servicio", cmr-be #855, le hizo falta un
// campo más). Sin lógica propia nueva: mismo form de siempre, un campo más.

// slug estable para la clave (= clave del tablero/pestaña).
function slugify(s: string) {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

type FormState = {
  clave: string;
  claveTouched: boolean; // the key was typed by hand (otherwise it follows the name)
  nombre: string;
  color: string;
  orden: string;
  grupoFacturacionId: string;
  productoId: string;
  requiereTecnico: boolean;
  requiereEnfermera: boolean;
  badge: boolean;
  allowSessionFixWithoutPackage: boolean;
  primaryPackageRule: "row" | "most_delivered";
  sessionUnit: "visit" | "vial";
  oneVialPerPatient: boolean;
  activo: boolean;
  startStep: string; // startStepMinutes as typed ("" = every slot)
  incluyeServicio: string; // includesServiceSlug ("" = ninguno)
};
const EMPTY: FormState = {
  clave: "",
  claveTouched: false,
  nombre: "",
  color: "#3b82f6",
  orden: "",
  grupoFacturacionId: "",
  productoId: "",
  requiereTecnico: false,
  requiereEnfermera: false,
  badge: true,
  allowSessionFixWithoutPackage: false,
  primaryPackageRule: "row",
  sessionUnit: "visit",
  oneVialPerPatient: false,
  activo: true,
  startStep: "",
  incluyeServicio: "",
};

function toForm(servicio: Servicio | null): FormState {
  if (!servicio) return EMPTY;
  return {
    clave: servicio.slug,
    claveTouched: true,
    nombre: servicio.name,
    color: servicio.color ?? "#3b82f6",
    orden: servicio.sortOrder != null ? String(servicio.sortOrder) : "",
    grupoFacturacionId: servicio.billingGroupId ?? "",
    productoId: servicio.productId ?? "",
    requiereTecnico: servicio.requiresTechnician,
    requiereEnfermera: servicio.requiresNurse,
    badge: servicio.badge,
    allowSessionFixWithoutPackage: servicio.allowSessionFixWithoutPackage,
    primaryPackageRule: servicio.primaryPackageRule ?? "row",
    sessionUnit: servicio.sessionUnit ?? "visit",
    oneVialPerPatient: servicio.oneVialPerPatient === true,
    activo: servicio.active,
    startStep: servicio.startStepMinutes != null ? String(servicio.startStepMinutes) : "",
    incluyeServicio: servicio.includesServiceSlug ?? "",
  };
}

export function ServicioForm({
  open,
  fila,
  esTodos,
  centro,
  centros,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  fila: FilaServicio | null;
  esTodos: boolean;
  centro: string; // centro seleccionado (editar SU fila en modo un-centro)
  centros: Centro[]; // alta = crear en TODOS los centros
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("servicios");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const servicio = fila?.rep ?? null;
  const isEdit = !!servicio;
  const editandoTodos = isEdit && esTodos; // editar la clave en todos los centros

  // Reset on EVERY open (not only on another id): a cancelled edit must not come back and slip into
  // every center through "Apply to all". `inicial` is the baseline for the dirty-only bulk payload.
  const inicial = toForm(servicio);
  const [form, update] = useDialogForm<FormState>(() => toForm(servicio), open, servicio?.id);
  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    update({ [k]: v } as Partial<FormState>);
  }

  const claveEff = isEdit || form.claveTouched ? form.clave : slugify(form.nombre);
  // Catálogo del selector "Incluye el servicio": el centro de la fila, o el primero disponible cuando
  // se edita "Todos los centros" (ahí `centro` llega vacío — ver el sentinela TODOS más arriba).
  const centroParaCatalogo = centro || centros[0]?.id || "";
  const ordenValido = !form.orden.trim() || Number.isFinite(Number(form.orden));
  const missing = missingFields([
    [t("field.nombre"), form.nombre.trim().length > 0],
    [t("field.clave"), claveEff.trim().length > 0],
  ]);

  // Payload común (sin activo ni clave) para editar la fila (un centro o multicentro).
  function payloadComun() {
    return {
      name: form.nombre.trim(),
      color: servicio ? colorToSave(servicio.color, inicial.color, form.color) : form.color,
      sortOrder: form.orden.trim() ? Number(form.orden) : undefined,
      billingGroupId: form.grupoFacturacionId || undefined,
      productId: form.productoId || undefined,
      requiresTechnician: form.requiereTecnico,
      requiresNurse: form.requiereEnfermera,
      badge: form.badge,
      allowSessionFixWithoutPackage: form.allowSessionFixWithoutPackage,
      primaryPackageRule: form.primaryPackageRule,
      sessionUnit: form.sessionUnit,
      oneVialPerPatient: form.oneVialPerPatient,
      startStepMinutes: startStepOf(form.startStep),
      includesServiceSlug: form.incluyeServicio || null,
    };
  }

  // Three saves, one guard: multi-center (PUT por-clave, the CORRECT endpoint — it does not iterate
  // updateServicio; only the fields the user CHANGED travel, see lib/servicios/bulk-diff.ts), one
  // center, or create in every center.
  const { submitting, submit } = useSubmit(
    async () => {
      if (editandoTodos && servicio) {
        const payload = payloadBulkDirty(inicial, form);
        const res = await updateServicioPorClave(servicio.slug, payload as UpdateServicioPorClavePayload, centro || undefined);
        const conCambios = res.actualizados.filter((a) => Object.keys(a.cambios).length > 0).length;
        toast.success(conCambios > 0 ? t("multiAplicado", { n: conCambios }) : t("multiSinCambios"));
      } else if (servicio) {
        await updateServicio(servicio.id, { ...payloadComun(), active: form.activo }, centro);
        toast.success(t("updated"));
      } else {
        const payload = { slug: claveEff.trim(), ...payloadComun() } as CreateServicioPayload;
        const destinos = centros.length ? centros : [{ id: centro, name: "" } as Centro];
        const resultados = await Promise.allSettled(destinos.map((c) => createServicio(payload, c.id)));
        const fallos = resultados.map((r, i) => (r.status === "rejected" ? destinos[i].name : null)).filter(Boolean);
        if (fallos.length === destinos.length) {
          throw (resultados.find((r) => r.status === "rejected") as PromiseRejectedResult).reason;
        }
        if (fallos.length > 0) toast.warning(t("createdParcial", { centros: fallos.join(", ") }));
        else toast.success(t("createdTodos", { n: destinos.length }));
      }
    },
    {
      onSuccess: () => {
        onOpenChange(false);
        onSaved();
      },
      onError: (err) => {
        toast.error(apiErrorLabel(err, tRoot));
        return true;
      },
    },
  );

  // El alcance REAL del bulk: los centros donde la clave EXISTE (fila.entradas),
  // no todos mis centros — el BE actualiza solo filas con esa clave.
  const afectados = editandoTodos && fila?.entradas?.length ? fila.entradas.map((e) => e.centro) : centros;
  const nombresCentros = afectados.map((c) => c.name).filter(Boolean).join(", ");

  // Multi-center: nothing changed → say so and close (nothing to send); otherwise confirm which
  // centers it touches before saving. `asking` stops a second Enter/click from queueing a second prompt.
  const asking = React.useRef(false);
  async function onSubmit() {
    if (editandoTodos) {
      if (asking.current) return;
      if (Object.keys(payloadBulkDirty(inicial, form)).length === 0) {
        toast.success(t("multiSinCambios"));
        onOpenChange(false);
        return;
      }
      asking.current = true;
      const ok = await confirm({
        title: t("multiConfirmTitle"),
        description: t("multiConfirmBody", { n: afectados.length, centros: nombresCentros }),
        confirmLabel: t("multiConfirmOk"),
      }).finally(() => (asking.current = false));
      if (!ok) return;
    }
    await submit();
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={isEdit ? (editandoTodos ? t("editTitleTodos") : t("editTitle")) : t("newTitle")}
      description={editandoTodos ? t("formHelpTodos") : isEdit ? t("formHelp") : t("formHelpAlta")}
      onSubmit={onSubmit}
      submitLabel={editandoTodos ? t("aplicarTodos") : tc("save")}
      submitting={submitting}
      missing={missing}
      blocked={!ordenValido}
      reason={ordenValido ? null : t("sortOrderInvalid")}
    >
      <Field label={t("field.nombre")} htmlFor="service-name" required>
        <Input id="service-name" value={form.nombre} onChange={(e) => set("nombre", e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("field.clave")} htmlFor="service-key" required={!isEdit}>
          <Input
            id="service-key"
            value={claveEff}
            onChange={(e) => update({ claveTouched: true, clave: e.target.value })}
            disabled={isEdit}
            className="font-mono"
          />
        </Field>
        <Field label={t("field.orden")} htmlFor="service-order">
          <Input id="service-order" inputMode="numeric" value={form.orden} onChange={(e) => set("orden", e.target.value)} placeholder="0" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ColorField id="service-color" label={t("field.color")} value={form.color} onChange={(v) => set("color", v)} />
        <StartStepField id="service-start-step" value={form.startStep} onChange={(v) => set("startStep", v)} />
      </div>

      <Field label={t("field.grupo")} htmlFor="service-group" hint={t("field.grupoHint")}>
        <GrupoSelect id="service-group" value={form.grupoFacturacionId} onChange={(id) => set("grupoFacturacionId", id)} />
      </Field>

      <Field label={t("field.producto")} htmlFor="service-product" hint={t("field.productoHint")}>
        <ProductoPicker id="service-product" value={form.productoId} onChange={(id) => set("productoId", id)} placeholder={t("field.productoNone")} />
      </Field>

      {centroParaCatalogo && (
        <IncludesServiceSelect
          id="service-includes"
          value={form.incluyeServicio}
          onChange={(v) => set("incluyeServicio", v)}
          centroId={centroParaCatalogo}
          excludeSlug={claveEff}
        />
      )}

      <Toggle label={t("field.requiereTecnico")} checked={form.requiereTecnico} onChange={(v) => set("requiereTecnico", v)} />
      <Toggle label={t("field.requiereEnfermera")} checked={form.requiereEnfermera} onChange={(v) => set("requiereEnfermera", v)} />
      <Toggle label={t("field.badge")} checked={form.badge} onChange={(v) => set("badge", v)} />
      {/* Igual que Activo: es por centro (cada fila Láser Bayamón/Caguas es su propio servicio),
          no se edita en "aplicar a todos los centros". Handoff HANDOFF-sesiones-sin-paquete-listo.md. */}
      {/* So are the primary package rule and the session unit (vial = the dose decides, cmr-be #700). */}
      {!editandoTodos && (
        <>
          <Toggle label={t("field.allowSessionFixWithoutPackage")} hint={t("field.allowSessionFixWithoutPackageHint")} checked={form.allowSessionFixWithoutPackage} onChange={(v) => set("allowSessionFixWithoutPackage", v)} />
          <PrimaryPackageRuleSelect id="service-primary-rule" value={form.primaryPackageRule} onChange={(v) => set("primaryPackageRule", v)} />
          <SessionUnitSelect id="service-session-unit" value={form.sessionUnit} onChange={(v) => set("sessionUnit", v)} />
        </>
      )}
      {/* oneVialPerPatient SÍ se edita en "Todos los centros" (cmr-be #903/904, BPC-157): el rollout del
          dueño lo prende por clave en los dos centros a la vez (PUT services/slug-by/:clave). */}
      <Toggle label={t("field.oneVialPerPatient")} hint={t("field.oneVialPerPatientHint")} checked={form.oneVialPerPatient} onChange={(v) => set("oneVialPerPatient", v)} />
      {/* Activo NO se edita en multicentro (es por centro); sí en un-centro. */}
      {isEdit && !editandoTodos && <Toggle label={t("field.activo")} checked={form.activo} onChange={(v) => set("activo", v)} />}
    </FormSheet>
  );
}
