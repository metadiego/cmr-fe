import type { Session, SupabaseClient } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { getActiveCentro, isClinicViewAll } from "@/lib/tenant";
import { handleSessionExpired, handleClockSkew } from "@/lib/auth/session-expired";
import { isClockSkewed } from "@/lib/auth/clock-skew";
import { oneCenterIds, type CenterChoice } from "@/lib/clinic-read-scope";
import {
  askConfirmation,
  askPastDayReason,
  CONFIRM_HEADER,
  CONFIRMATION_DECLINED,
  CHANGE_REASON_HEADER,
  PAST_DAY_ACTION,
  notifyPastDayChanged,
  readConfirmation,
  readPastDayConfirmation,
  readPastDayReasonRequired,
} from "./confirm-action";
import {
  ApiError,
  type ApiEnvelope,
  type ApiErrorShape,
  type Paginated,
} from "./types";

// Margen para considerar un access token "por vencer" y refrescarlo ANTES de la llamada (segundos).
const REFRESH_MARGEN_S = 60;

// Refresh DEDUPLICADO. Varias peticiones concurrentes cerca del vencimiento del token llamaban cada una a
// refreshSession(). El refresh token de Supabase ROTA (un solo uso): refrescos concurrentes consumen el
// mismo token → los perdedores reciben "Already Used", gotrue limpia la sesión en memoria y getSession()
// pasa a devolver null → las siguientes llamadas van SIN Authorization → 401. Compartiendo UNA sola promesa
// de refresh entre las llamadas concurrentes se elimina la carrera.
let refreshEnVuelo: Promise<Session | null> | null = null;
function refreshDeduped(supabase: SupabaseClient): Promise<Session | null> {
  if (!refreshEnVuelo) {
    refreshEnVuelo = supabase.auth
      .refreshSession()
      .then(({ data }) => data.session ?? null)
      .catch(() => null)
      .finally(() => {
        refreshEnVuelo = null;
      });
  }
  return refreshEnVuelo;
}

// Reads the current Supabase session (browser) and builds auth + tenant headers.
// No session → no headers (the BE will respond 401, surfaced as an ApiError).
// X-Tenant-ID comes from the user-selected active center (cookie), falling back
// to the session's app_metadata.clinic_id.
// `tenant`: undefined → default (active-center cookie / clinic_id); a string →
// force that center; null → OMIT X-Tenant-ID (multi-center "combined" reads).
async function authHeaders(
  tenant?: string | null,
): Promise<Record<string, string>> {
  const supabase = createClient();
  let {
    data: { session },
  } = await supabase.auth.getSession();

  if (session?.expires_at) {
    // Refresh PROACTIVO (deduplicado): si el token ya venció o le quedan <60s, refrescarlo antes de mandar
    // la llamada para no enviar un token muerto (raíz del 401 tras ~15 min, QA-001). Si el refresh falla
    // (red o refresh token muerto) seguimos con el token actual y el 401 se maneja abajo (aviso claro).
    const restanteS = session.expires_at - Math.floor(Date.now() / 1000);
    if (restanteS < REFRESH_MARGEN_S) {
      const refreshed = await refreshDeduped(supabase);
      if (refreshed) session = refreshed;
    }
  } else if (!session) {
    // getSession() devolvió null pese a haber sesión (ventana durante una rotación de token o una firma
    // concurrente). Mandar la petición SIN token daría un 401 que la app interpreta como "deslogueado"
    // (nav vacío + "Iniciar sesión"). En su lugar intentamos recuperar la sesión con un refresh
    // deduplicado; si de verdad no hay sesión, `refreshSession` devuelve null y seguimos sin token.
    session = await refreshDeduped(supabase);
    if (!session) {
      // getSession() Y el refresh de recuperación volvieron null los dos: la sesión está de verdad
      // muerta (incidente Vanesa Claudio, 30-nov-2026 — causa real: el reloj de su equipo, ver más
      // abajo). Sin esto, la petición sale SIN Authorization, el BE la rechaza con 401 "Missing
      // authorization header", pero como `teniaToken` abajo queda en false el chequeo
      // `401 && teniaToken` de rawRequest() nunca entra — handleSessionExpired() jamás se disparaba
      // y cada pantalla/polling seguía reintentando el refresh en silencio para siempre (de ahí
      // también el aluvión de refresh tokens). Avisar aquí mismo y cortar con el login.
      handleSessionExpired();
    }
  }

  // Reloj local lejos del reloj del servidor (visto en `iat` del JWT vs Date.now(), sin red extra):
  // causa real confirmada del incidente — un reloj adelantado hace que un token recién emitido ya
  // «parezca» vencido, así que la app lo refresca de inmediato, agota el refresh token (que rota de
  // un solo uso) y Supabase mata la sesión por reuse-detection — en segundos, en loop, sin aviso.
  if (session?.access_token && isClockSkewed(session.access_token)) {
    handleClockSkew();
  }

  const headers: Record<string, string> = {};
  if (session?.access_token) {
    headers["Authorization"] = `Bearer ${session.access_token}`;
    const clinicId =
      tenant === null
        ? undefined
        : (tenant ?? getActiveCentro() ?? session.user.app_metadata?.clinic_id);
    if (clinicId) {
      headers["X-Tenant-ID"] = String(clinicId);
    }
  }
  return headers;
}

// Core fetch: attaches auth/tenant headers, parses the JSON body, and on a
// non-2xx response throws an ApiError (preserving the BE's labelKey for i18n).
// Returns the full { data, meta } envelope so callers can read pagination.
async function rawRequest<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<ApiEnvelope<T> | null> {
  // Una corrida de la petición con los headers de auth frescos del momento.
  const doFetch = async () => {
    const auth = await authHeaders(tenant);
    const res = await fetch(`${env.API_BASE_URL}${path}`, {
      // Datos siempre frescos: el BE manda ETag y sin no-store el navegador servía
      // respuestas cacheadas (menú/tablero viejos aunque el dato ya cambió). Esta app
      // es data-driven/en-vivo → nunca queremos caché HTTP de la API.
      cache: "no-store",
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...auth,
        ...init.headers,
      },
    });
    return { res, teniaToken: !!auth["Authorization"] };
  };

  let { res, teniaToken } = await doFetch();

  // 401 con token adjunto = el BE rechazó nuestra sesión. Intentar UN refresh (deduplicado) y reintentar
  // (recuperación silenciosa cuando el refresh token sigue vivo). Solo si el REFRESH FALLA se considera la
  // sesión muerta → aviso CLARO + login (QA-001). Si el refresh funciona pero el reintento SIGUE en 401, NO
  // es sesión caducada (p. ej. 401 de recurso/tenant): se deja surgir como ApiError normal y NO se expulsa.
  if (res.status === 401 && teniaToken) {
    const refreshed = await refreshDeduped(createClient());
    if (refreshed) {
      ({ res, teniaToken } = await doFetch());
    } else {
      handleSessionExpired();
    }
  }

  let body: unknown =
    res.status === 204 ? null : await res.json().catch(() => null);

  // The safety shield (428 ACTION_REQUIRES_CONFIRMATION, lib/api/confirm-action.ts): ask, and on
  // «Aceptar» repeat the SAME request with X-Confirm-Action. A LOOP, not a single retry: the past-day
  // guard (BE PR #582-583) can make the SAME write need a reason first (400, no header at all) and
  // THEN the usual confirmation (428) once it has one — and a write can need its generic confirmation
  // AND the past-day one, in either order. Confirmed actions accumulate comma-joined
  // (`X-Confirm-Action: invoice.void,cash.past_day.modify`); the reason, once given, rides every
  // retry after it (`X-Change-Reason`). Bounded so a BE bug can't loop forever.
  const confirmedActions = new Set<string>();
  let changeReason: string | null = null;
  for (let attempt = 0; attempt < 4 && !res.ok; attempt++) {
    const errBody = (body as ApiErrorShape | null)?.error;

    const reasonReq = readPastDayReasonRequired(res.status, errBody);
    if (reasonReq) {
      const picked = await askPastDayReason({ day: reasonReq.day });
      if (!picked) {
        throw new ApiError(CONFIRMATION_DECLINED, "Not confirmed", res.status, undefined, undefined, errBody);
      }
      changeReason = picked.reason;
    } else {
      const pastDayShield = readPastDayConfirmation(res.status, errBody);
      if (pastDayShield) {
        const picked = await askPastDayReason({ ...pastDayShield, reason: changeReason ?? undefined });
        if (!picked) {
          throw new ApiError(CONFIRMATION_DECLINED, "Not confirmed", 428, undefined, undefined, errBody);
        }
        changeReason = picked.reason;
        confirmedActions.add(PAST_DAY_ACTION);
      } else {
        const shield = readConfirmation(res.status, errBody);
        if (!shield) break; // not a confirmation-shaped error — let it fall through and throw below
        if (!(await askConfirmation(shield))) {
          throw new ApiError(CONFIRMATION_DECLINED, "Not confirmed", 428, undefined, undefined, errBody);
        }
        confirmedActions.add(shield.action);
      }
    }

    init = {
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        ...(confirmedActions.size ? { [CONFIRM_HEADER]: Array.from(confirmedActions).join(",") } : {}),
        ...(changeReason ? { [CHANGE_REASON_HEADER]: encodeURIComponent(changeReason) } : {}),
      },
    };
    ({ res } = await doFetch());
    body = res.status === 204 ? null : await res.json().catch(() => null);
  }

  // Aviso silencioso (no bloquea nada, ya se escribió): la hoja de un día ya firmado cambió.
  const advertencias = (body as { meta?: { advertencias?: Array<{ code?: string; labelKey?: string; day?: string; action?: string }> } } | null)?.meta?.advertencias;
  advertencias?.forEach((w) => {
    if (w.code === "CASH_PAST_DAY_CHANGED") notifyPastDayChanged(w);
  });

  if (!res.ok) {
    const err = (body as ApiErrorShape | null)?.error;
    throw new ApiError(
      err?.code ?? "INTERNAL_ERROR",
      err?.message ?? res.statusText,
      res.status,
      err?.details,
      err?.labelKey,
      err,
    );
  }

  return body == null ? null : (body as ApiEnvelope<T>);
}

// Core request: takes an absolute path on the BE (e.g. "/api/health"),
// attaches auth/tenant headers, and unwraps the { data, meta } envelope.
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<T> {
  const envelope = await rawRequest<T>(path, init, tenant);
  return envelope == null ? (undefined as T) : envelope.data;
}

// Like apiRequest but keeps meta.pagination (and meta.clinicScope), returning { items, pagination, clinicScope }.
// Falls back to a single-page shape when the BE omits meta.pagination.
export async function apiRequestPaged<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<Paginated<T>> {
  const envelope = await rawRequest<T[]>(path, init, tenant);
  const items = (envelope?.data ?? []) as T[];
  const pagination = envelope?.meta.pagination ?? {
    total: items.length,
    page: 1,
    limit: items.length,
  };
  return { items, pagination, clinicScope: envelope?.meta.clinicScope };
}

// Convenience for versioned feature endpoints: apiFetch("/api-keys") → /api/v2/api-keys.
export function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<T> {
  return apiRequest<T>(`/api/v2${path}`, init, tenant);
}

// Paginated variant of apiFetch (prefixes /api/v2).
// `tenant`: undefined → default center; a string → force it; null → OMIT
// X-Tenant-ID (multi-center "combined" read, e.g. master viewing all centers).
export function apiFetchPaged<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<Paginated<T>> {
  return apiRequestPaged<T>(`/api/v2${path}`, init, tenant);
}

// Like apiFetch but returns the FULL envelope ({ data, meta }) so callers can
// read meta extras (e.g. meta.advertencias on cita create). Prefixes /api/v2.
export async function apiFetchEnvelope<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<ApiEnvelope<T>> {
  const envelope = await rawRequest<T>(`/api/v2${path}`, init, tenant);
  return (
    envelope ?? { data: undefined as T, meta: { timestamp: "", requestId: "" } }
  );
}

// CARRIL v1 EXPLÍCITO para el puñado de endpoints que TODAVÍA no tienen versión inglesa
// en el backend (verificado: `/auditoria/*` y `/me/centros-donde-puedo` dan 404 bajo /api/v2).
// NO es un parche de traducción: es llamar a la única versión que existe hoy para esos endpoints,
// que responden con campos en ESPAÑOL. Retirar en cuanto el BE publique su v2 (ver handoff
// docs/specs/api-v2-huecos-handoff-be.md). El resto de la app usa /api/v2 (inglés).
export function apiFetchV1<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<T> {
  return apiRequest<T>(`/api/v1${path}`, init, tenant);
}
export function apiFetchPagedV1<T>(
  path: string,
  init: RequestInit = {},
  tenant?: string | null,
): Promise<Paginated<T>> {
  return apiRequestPaged<T>(`/api/v1${path}`, init, tenant);
}

// `path` of a read with its centers named as `?centerIds=` (lib/clinic-read-scope.ts `oneCenterIds`):
// the picked `tenant`, a clinic filter's list, nothing for every center in scope (`null` or `[]`), else
// the center X-Tenant-ID carries — or, with the top bar on «Ambos», nothing. The BE reads every center in
// scope when none is named.
export async function oneCenterPath(path: string, tenant?: CenterChoice): Promise<string> {
  const active = getActiveCentro();
  let sessionCenter: string | null = null;
  if (tenant === undefined && !active) {
    const { data } = await createClient().auth.getSession();
    sessionCenter = (data.session?.user.app_metadata?.clinic_id as string | undefined) ?? null;
  }
  const ids = oneCenterIds(tenant, active, sessionCenter, isClinicViewAll());
  if (!ids) return path;
  return `${path}${path.includes("?") ? "&" : "?"}centerIds=${ids.map(encodeURIComponent).join(",")}`;
}

export { tenantOf } from "@/lib/clinic-read-scope";
