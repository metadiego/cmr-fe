import type { components } from "./schema";
import { apiFetch, oneCenterPath, tenantOf } from "./client";
import type { CenterChoice } from "@/lib/clinic-read-scope";
import { createClient } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { streamError } from "@/lib/api/stream-retry";

// Comunicaciones = dominio ÚNICO que fusiona alertas (canal interno/campana) +
// notificaciones (canales salientes). Ruta canónica /comunicaciones (los alias
// /alertas y /notificaciones están deprecados — NO usarlos). Verificado prod 2026-07-13.

// metadata viene como Record<string,never> en OpenAPI (quirk) → lo tipamos usable.
// `clinicId`/`clinicName`: the alert's clinic (clinic-read-scope: the list spans every clinic where the
// person holds alertas.read; the BE adds `clinicName` to each row, not yet in the generated schema).
export type Alerta = Omit<components["schemas"]["AlertaEntity"], "metadata"> & {
  metadata: Record<string, unknown> | null;
  clinicId?: string | null;
  clinicName?: string | null;
};
// El BE agregó `dominio` (inventario|caja|clinico|agenda|…) y `color` (clave SEMÁNTICA: verde|ambar|
// rojo|azul|violeta|gris, NO un hex) a cada tipo — la campana los mapea a la paleta. El schema generado
// aún no los refleja (drift pendiente de gen:api). Ambos null = caer al color por severidad.
// Handoff alertas-color-campanita.
export type TipoAlerta = components["schemas"]["TipoAlertaEntity"] & {
  domain?: string | null;
  color?: string | null; // se dice igual (CAMPOS_IGUALES)
};
// Same for the notifications log (notificaciones.read).
export type Notificacion = components["schemas"]["NotificacionEntity"] & {
  clinicId?: string | null;
  clinicName?: string | null;
};
export type Plantilla = components["schemas"]["PlantillaNotificacionEntity"];
export type EnviarNotificacionPayload = components["schemas"]["EnviarNotificacionDto"];
export type CreatePlantillaPayload = components["schemas"]["CreatePlantillaDto"];

// GET /alerts responde { data:[...], unread } (doble-anidado; apiFetch quita el
// envelope externo → aquí llega ya como { data, unread }).
// OJO (hueco BE): el interceptor de v2 trata `data` como bolsa OPACA → las alertas de DENTRO NO se
// traducen y llegan con claves en español (más un `miEstado` que no está en el mapa), pese a que el
// tipo generado `AlertaEntity` está en inglés. Ver reporte (bloqueante para la campana en v2).
export interface AlertasResponse {
  data: Alerta[];
  unread: number;
}

// `choice` null (default) = every clinic where the person holds alertas.read; ids = only those.
export async function listAlertas(choice: CenterChoice = null): Promise<AlertasResponse> {
  return apiFetch<AlertasResponse>(await oneCenterPath(`/communications/alerts`, choice), undefined, tenantOf(choice));
}
export function marcarLeida(id: string): Promise<unknown> {
  return apiFetch(`/communications/alerts/${id}/read`, { method: "POST" });
}
export function acusarAlerta(id: string): Promise<unknown> {
  return apiFetch(`/communications/alerts/${id}/acknowledge`, { method: "POST" });
}
export function resolverAlerta(id: string): Promise<unknown> {
  return apiFetch(`/communications/alerts/${id}/resolve`, { method: "POST" });
}
export function descartarAlerta(id: string): Promise<unknown> {
  return apiFetch(`/communications/alerts/${id}/dismiss`, { method: "POST" });
}
export function listTiposAlerta(): Promise<TipoAlerta[]> {
  return apiFetch<TipoAlerta[]>(`/communications/alert-types`);
}
export type UpdateTipoAlertaPayload = components["schemas"]["UpdateTipoAlertaDto"];
export function actualizarTipoAlerta(id: string, patch: UpdateTipoAlertaPayload): Promise<TipoAlerta> {
  return apiFetch<TipoAlerta>(`/communications/alert-types/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

// Ruta en la app para una alerta accionable (deep-link por su origen/metadata).
export function alertaHref(a: Alerta): string | null {
  const tid =
    // `metadata` es una bolsa OPACA → sus claves NO se traducen: se lee `transferenciaId` en español.
    (a.metadata?.transferenciaId as string | undefined) ??
    (a.sourceEntity === "transferencia_inventario" ? a.sourceId ?? undefined : undefined);
  if (tid) return `/inventory/transfers/${tid}`; // the English route since the reorg (the Spanish one 404s)
  // cmr-be #813: a transfer between centers waiting for this center to accept it → the inbox.
  const lk = a.metadata?.labelKey;
  if (typeof lk === "string" && lk.startsWith("transfers.incoming.")) return "/patients/incoming-transfers";
  // A report about CMR itself: only admins receive it.
  if (a.sourceEntity === "issue_report") return a.sourceId ? `/admin/reports/${a.sourceId}` : "/admin/reports";
  return null;
}

// Notificaciones (canales salientes).
// `choice` null (default) = every clinic where the person holds notificaciones.read; ids = only those.
export async function listNotificaciones(citaId?: string, choice: CenterChoice = null): Promise<Notificacion[]> {
  const qs = citaId ? `?appointmentId=${encodeURIComponent(citaId)}` : "";
  return apiFetch<Notificacion[]>(
    await oneCenterPath(`/communications/notifications${qs}`, choice),
    undefined,
    tenantOf(choice),
  );
}
export function enviarNotificacion(
  payload: EnviarNotificacionPayload,
): Promise<Notificacion> {
  return apiFetch<Notificacion>(`/communications/notifications/send`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// «Enviar por SMS» las citas agendadas (handoff sms-citas-agendadas, cmr-be #840): texts the patient's
// own upcoming appointments via the center's `appointments.schedule` template. `phone` overrides the
// patient's own on file. The response's own shape is not in the generated schema (BE quirk, see the
// `EnviarNotificacionDto` comment above) — hand-typed from the handoff's verified GET.
export interface ScheduleSmsItem {
  kind: "medical" | "service";
  id: string;
}
export interface ScheduleSmsResult {
  status: "enviada" | "fallida" | "pendiente";
  destination: string | null;
  body: string;
  providerReference: string | null;
  error: string | null;
  skipped: ScheduleSmsItem[];
}
export function sendScheduleSms(
  payload: { patientId: string; items: ScheduleSmsItem[]; phone?: string },
  centerId?: string,
): Promise<ScheduleSmsResult> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch<ScheduleSmsResult>(
    `/communications/notifications/agenda${qs}`,
    { method: "POST", body: JSON.stringify(payload) },
    centerId,
  );
}
// SMS settings per center (cmr-be #841, handoff addendum sms-citas-agendadas — verified with a real
// GET in production). `smsFromNumber` null = the server's own default (shown via `effectiveFromNumber`).
export type SmsSettings = {
  clinicId: string;
  clinicName: string | null;
  smsFromNumber: string | null;
  effectiveFromNumber: string | null;
  allowedCountryCodes: string[];
  providerConfigured: boolean;
};
export function getSmsSettings(centerId?: string | null): Promise<SmsSettings[]> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch<SmsSettings[]>(`/communications/sms/settings${qs}`, {}, centerId ?? undefined);
}
// Permission `notifications.config`.
export function putSmsSettings(
  body: { clinicId: string; smsFromNumber: string | null; allowedCountryCodes: string[] },
  centerId?: string | null,
): Promise<{ clinicId: string; previous: unknown; current: unknown }> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch(`/communications/sms/settings${qs}`, { method: "PUT", body: JSON.stringify(body) }, centerId ?? undefined);
}

// Templates of the clinics `choice` names (the top bar's), each with `clinicName`.
export async function listPlantillas(choice?: CenterChoice): Promise<(Plantilla & { clinicName?: string | null })[]> {
  return apiFetch(await oneCenterPath(`/communications/notifications/templates`, choice), undefined, tenantOf(choice));
}
// Alta de plantilla — endpoint del dominio único (RBAC: notificaciones.config; el BE es la autoridad).
// `clinicId`: the clinic it is created in (X-Tenant-ID); undefined = the working clinic.
export function crearPlantilla(payload: CreatePlantillaPayload, clinicId?: string): Promise<Plantilla> {
  return apiFetch<Plantilla>(`/communications/notifications/templates`, {
    method: "POST",
    body: JSON.stringify(payload),
  }, clinicId);
}

// Edit a template's body/subject/active flag (cmr-be #843, handoff addendum sms-citas-agendadas,
// 05-dic-2026). Permission `notifications.config` in the template's own center; read-only center → 403.
// The request body genuinely uses the BE's internal Spanish field names (UpdatePlantillaDto —
// asunto/cuerpo/activo — not yet englishified, unlike the rest of this entity): verified directly
// against cmr-be src/modules/notificaciones/dto/notificacion.dto.ts, not just the handoff's prose.
// The response keeps the entity's English shape, same as `listPlantillas`.
export function actualizarPlantilla(
  id: string,
  patch: { asunto?: string; cuerpo?: string; activo?: boolean },
  clinicId?: string,
): Promise<{ previous: Plantilla; current: Plantilla }> {
  return apiFetch(`/communications/notifications/templates/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  }, clinicId);
}

// SSE de la campana (via fetch stream; EventSource no puede mandar Authorization).
// onEvent se llama por cada frame → el consumidor refetchea. Abortar para desconectar.
export async function subscribeAlertas(opts: {
  centroId?: string | null;
  onEvent: () => void;
  onOpen?: () => void;
  signal: AbortSignal;
}): Promise<void> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = { Accept: "text/event-stream" };
  if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;
  if (typeof opts.centroId === "string" && opts.centroId) headers["X-Tenant-ID"] = opts.centroId;

  // v2 + dominio en inglés. El subpath `alertas/stream` NO tiene alias en inglés en el BE (@Sse Spanish);
  // el frame SSE viaja dentro de `data` (bolsa opaca) → `entidad` sigue en español y se filtra abajo tal cual.
  const res = await fetch(`${env.API_BASE_URL}/api/v2/communications/alertas/stream`, {
    headers,
    signal: opts.signal,
  });
  if (!res.ok || !res.body) throw await streamError(res);
  opts.onOpen?.();

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, sep);
      buf = buf.slice(sep + 2);
      // Reunir las líneas `data:` del frame. Filtrar por `entidad === 'alerta'` para no refetchear
      // ante CUALQUIER evento del centro (el stream emite todo): ruido, no rotura. Si el payload no
      // trae `entidad` o no parsea, refetcheamos igual (mejor de más que perder una alerta).
      const dataStr = frame
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("\n");
      if (!dataStr) continue;
      let entidad: unknown;
      try {
        entidad = (JSON.parse(dataStr) as { entidad?: unknown }).entidad;
      } catch {
        entidad = undefined;
      }
      if (entidad === undefined || entidad === "alerta") opts.onEvent();
    }
  }
}
