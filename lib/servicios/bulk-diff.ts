// Payload "dirty-only" para la edición multicentro (Aplicar a todos los centros).
//
// Regla (fix del review del PR #2): al bulk SOLO van los campos que el usuario
// CAMBIÓ respecto al estado inicial del formulario. Nunca se envía el form
// completo sembrado desde el centro representativo — eso aplanaba diferencias
// legítimas entre centros (p. ej. `orden`) que el usuario nunca tocó.
//
// Limpiar grupo/producto (valor inicial → vacío) envía `null` EXPLÍCITO: el BE
// lo acepta para desanclar en todos los centros (undefined = "sin cambio").
// `orden` es NOT NULL en el BE: vacío o no numérico se OMITE (no hay "limpiar").

export type BulkFormValues = {
  nombre: string;
  color: string;
  orden: string;
  grupoFacturacionId: string;
  productoId: string;
  requiereTecnico: boolean;
  requiereEnfermera: boolean;
  badge: boolean;
  oneVialPerPatient: boolean;
  startStep: string;
  incluyeServicio: string;
};

// El PAYLOAD que sale al BE va en INGLÉS (API v2): el estado del formulario
// (BulkFormValues) es interno del FE y sigue en español, pero aquí se traduce al
// enviar (name/sortOrder/billingGroupId/productId/requiresTechnician/requiresNurse;
// color y badge se dicen igual). Antes salía en español bajo un cast y el BE v2 lo
// ignoraba en silencio. Ver docs/specs/api-v2-en-ingles.md.
export type BulkDirtyPayload = {
  name?: string;
  color?: string;
  sortOrder?: number;
  billingGroupId?: string | null;
  productId?: string | null;
  requiresTechnician?: boolean;
  requiresNurse?: boolean;
  badge?: boolean;
  oneVialPerPatient?: boolean;
  startStepMinutes?: number | null;
  includesServiceSlug?: string | null;
};

/** Minutes between start times as typed; empty or not a number = null (every 5 minutes). */
export function startStepOf(typed: string): number | null {
  return Number(typed) > 0 ? Number(typed) : null;
}

/**
 * The color to save. The picker cannot show "no color", so a service without one opens with a default:
 * that default is saved only if the user picked another (undefined = leave it as it is).
 */
export function colorToSave(stored: string | null | undefined, initial: string, typed: string): string | undefined {
  return !stored && typed === initial ? undefined : typed;
}

export function payloadBulkDirty(
  inicial: BulkFormValues,
  actual: BulkFormValues,
): BulkDirtyPayload {
  const out: BulkDirtyPayload = {};
  if (actual.nombre.trim() !== inicial.nombre.trim() && actual.nombre.trim()) {
    out.name = actual.nombre.trim();
  }
  if (actual.color !== inicial.color) out.color = actual.color;
  if (actual.orden.trim() !== inicial.orden.trim()) {
    const n = Number(actual.orden);
    if (actual.orden.trim() && Number.isFinite(n)) out.sortOrder = n;
  }
  if (actual.grupoFacturacionId !== inicial.grupoFacturacionId) {
    out.billingGroupId = actual.grupoFacturacionId || null;
  }
  if (actual.productoId !== inicial.productoId) {
    out.productId = actual.productoId || null;
  }
  if (actual.requiereTecnico !== inicial.requiereTecnico) {
    out.requiresTechnician = actual.requiereTecnico;
  }
  if (actual.requiereEnfermera !== inicial.requiereEnfermera) {
    out.requiresNurse = actual.requiereEnfermera;
  }
  if (actual.badge !== inicial.badge) out.badge = actual.badge;
  if (actual.oneVialPerPatient !== inicial.oneVialPerPatient) {
    out.oneVialPerPatient = actual.oneVialPerPatient;
  }
  if (startStepOf(actual.startStep) !== startStepOf(inicial.startStep)) {
    out.startStepMinutes = startStepOf(actual.startStep);
  }
  if (actual.incluyeServicio !== inicial.incluyeServicio) {
    out.includesServiceSlug = actual.incluyeServicio || null;
  }
  return out;
}
