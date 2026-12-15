import { toast } from "sonner";

import { ApiError } from "./types";
import { CONFIRMATION_DECLINED } from "./confirm-action";
import { staffAbsentLabel, windowBookerCapLabel } from "./cita-errors";

// Minimal shape of a next-intl translator: t(key) → string. Kept loose so any
// namespace's `useTranslations(...)` result can be passed.
type Translate = (key: string, values?: Record<string, string | number>) => string;

// The BE puts an error's own values next to its labelKey (e.g. {formaPago}, {sobrante}): pass the plain
// ones to the translator so «{formaPago} no lleva dinero» reads with the real name.
function errorValues(err: ApiError): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(err.data ?? {})) if (typeof v === "string" || typeof v === "number") out[k] = v;
  return out;
}

// Uniform error string for toasts/inline messages across the app.
export function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.code} · ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

// i18n-aware error string: prefer the BE's labelKey (translated) and fall back
// to the raw message. Pass the translator for the namespace the labelKey lives
// in (or a root translator). Without a translator, behaves like apiErrorMessage.
// Rate limit (429/ThrottlerException): detectable por status/code o por el texto crudo.
export function isRateLimited(err: unknown): boolean {
  if (err instanceof ApiError) return err.status === 429 || err.code === "RATE_LIMITED";
  const msg = err instanceof Error ? err.message : String(err);
  return /RATE_LIMITED|Too Many Requests|ThrottlerException/i.test(msg);
}

// Detalle de validación del BE (400 con `error.details`), para no dejar el fallo mudo: un
// "Validation failed" a secas es indistinguible de una pantalla rota. Devuelve los mensajes
// (con su `field` si viene) en una línea, o "" si no hay detalles.
export function apiErrorDetails(err: unknown): string {
  if (!(err instanceof ApiError) || !err.details?.length) return "";
  return err.details
    .map((d) => (d.field ? `${d.field}: ${d.message}` : d.message))
    .filter(Boolean)
    .join("; ");
}

function baseErrorLabel(err: unknown, t?: Translate): string {
  if (t && isRateLimited(err)) {
    const m = t("common.rateLimited");
    if (m && m !== "common.rateLimited") return m;
  }
  if (err instanceof ApiError && err.labelKey && t) {
    let translated: string;
    try {
      // Dispatched by labelKey, not code: the BE's actual staff-absence rejection carries the
      // generic VALIDATION_ERROR code (verified live 01-dic-2026), so code-matching never fires.
      // staffAbsentLabel also copes with from/to missing from the body entirely (see its comment).
      translated =
        err.labelKey === "citas.staffAbsent"
          ? staffAbsentLabel(err.data ?? {}, t)
          : err.labelKey === "therapies.windowBookerCapReached"
            ? windowBookerCapLabel(err.data ?? {}, t)
            : t(err.labelKey, errorValues(err));
    } catch {
      translated = err.labelKey;
    }
    // next-intl returns the key itself on a miss → fall back to la traducción por código o al mensaje.
    if (translated && translated !== err.labelKey) return translated;
  }
  // Fallback por CÓDIGO: algunos errores (p. ej. TENANT_NOT_FOUND, VIGENCIA_INVALIDA) llegan sin
  // labelKey. Se intenta `errores.<CODE>` con el traductor raíz; si no resuelve, se usa el mensaje.
  if (err instanceof ApiError && err.code && t) {
    const key = `errores.${err.code}`;
    try {
      const tr = t(key);
      if (tr && tr !== key) return tr;
    } catch {
      /* traductor de otro namespace: ignorar */
    }
    return err.message;
  }
  return apiErrorMessage(err);
}

export function apiErrorLabel(err: unknown, t?: Translate): string {
  const base = baseErrorLabel(err, t);
  // Anexa el detalle de validación (si lo hay y no está ya incluido): así un 400 "Validation failed"
  // dice QUÉ campo falló, en vez de fallar en silencio. Handoff alta-de-paciente-mostrar-el-error.
  const detalle = apiErrorDetails(err);
  return detalle && !base.includes(detalle) ? `${base}: ${detalle}` : base;
}

// Shows an error toast using the i18n-aware label.
export function toastError(err: unknown, t?: Translate): void {
  // «Cancelar» on the confirmation dialog: the person chose; nothing failed, nothing to say.
  if (err instanceof ApiError && err.code === CONFIRMATION_DECLINED) return;
  toast.error(apiErrorLabel(err, t));
}
