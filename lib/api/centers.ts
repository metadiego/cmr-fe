import type { components } from "./schema";
import { apiFetch, apiFetchV1 } from "./client";

export interface Centro {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  active?: boolean;
  // Datos fiscales por centro (CentroEntity) — para el editor de empresa.
  // El GET /tax-details expone `address` (combinada) pero para editar se usan
  // los campos crudos del centro: taxAddress + zipCode (asimetría del contrato BE).
  legalName?: string | null;
  tradeName?: string | null;
  taxRegistration?: string | null;
  taxRegistrationLabel?: string | null;
  phone?: string | null;
  taxAddress?: string | null;
  zipCode?: string | null;
  website?: string | null;
  invoiceFooter?: string | null;
  logoUrl?: string | null; // se dice igual (CAMPOS_IGUALES)
  // Booking channels that claim a patient with no owner (cmr-be #744); default callcenter + webhook.
  portfolioClaimChannels?: string[] | null;
  // Enganche facturación↔frontdesk: al saldar una factura del día, cada línea a_la_entrega
  // entra sola al frontdesk marcada "presente". Default true; se apaga por centro (PR #172).
  frontdeskAutoPresent?: boolean | null;
  // Pestaña Consulta dentro de Frontdesk (handoff consulta-como-pestana-del-frontdesk): si el centro
  // la enseña (default sí) y en qué posición entre las de servicio (`null` = al final). Verificado en
  // vivo 2026-10-01 contra `/auth/me/centers` — ya están en el BE aunque `schema.d.ts` todavía no los
  // trae (gen:api necesita el BE local en :3001, no disponible en esta sesión).
  frontdeskShowsConsultation?: boolean | null;
  frontdeskConsultationOrder?: number | null;
  // Auto-presente al AGENDAR para HOY desde «Programar Citas» (con el paciente delante): la sesión de un
  // servicio agendado para hoy nace ya «presente». Por par (servicio,fecha); «hoy» lo decide el BE con la
  // zona del centro. Default FALSE (al revés que los otros dos). BE PR #382. Handoff el-tercer-interruptor-de-auto-presente.
  autoPresentSameDayBooking?: boolean | null;
  // Which channels make a same-day booking born present (frontdesk | callcenter | webhook | ia).
  // Absent until the BE ships feat/same-day-auto-present-by-channel. Handoff cita-del-mismo-dia-canales-config.
  autoPresentSameDayChannels?: string[] | null;
  // Reopen an issued invoice to correct it (same number): on/off and how many days back (null = no
  // limit, 0 = same day only). Handoff reabrir-factura-handoff-fe.
  invoiceReopenEnabled?: components["schemas"]["CentroEntity"]["invoiceReopenEnabled"] | null;
  invoiceReopenWindowDays?: components["schemas"]["CentroEntity"]["invoiceReopenWindowDays"];
  // Incoming transfers wait for acceptance (default true); the DESTINATION decides (cmr-be #882). Absent
  // until that BE is deployed, so the settings screen hides the switch then.
  transfersRequireAcceptance?: boolean | null;
}

// PUT /centers/:id/tax-details — patch parcial (todos opcionales). La dirección
// se ENVÍA como `taxAddress` (el GET la lee como `address`). RBAC centro.fiscal.write.
export type DatosFiscalesPayload = components["schemas"]["UpdateDatosFiscalesDto"];

export function updateDatosFiscales(
  centroId: string,
  payload: DatosFiscalesPayload,
): Promise<unknown> {
  return apiFetch(
    `/centers/${centroId}/tax-details`,
    { method: "PUT", body: JSON.stringify(payload) },
    centroId,
  );
}

// How many days AHEAD the patient-desk finder also looks for unconfirmed appointments (cmr-be #785; 0 =
// today only, the default; max 30). Read from GET /centers/:id/tax-details, same name in v1 and v2
// (verified live 1-dec-2026, Bayamón and Caguas). Any failure reads as 0: the finder then works as before.
export async function getDeskUnconfirmedLookahead(centroId: string): Promise<number> {
  const d = await apiFetch<{ deskUnconfirmedLookaheadDays?: number | null }>(
    `/centers/${centroId}/tax-details`,
    {},
    centroId,
  ).catch(() => null);
  return d?.deskUnconfirmedLookaheadDays ?? 0;
}

export interface CreateCenterPayload {
  name: string;
  code: string;
  address?: string;
  active?: boolean;
}

// PUT /centers/:id — edita el centro, INCLUIDO el logo del membrete (RBAC centros.update).
// Es el endpoint que faltaba: /tax-details NO acepta el logo, por eso el membrete salía vacío en TODA
// hoja impresa. El DTO del BE (UpdateCentroDto) usa claves en ESPAÑOL — es el contrato de este endpoint,
// no un descuido (ver hojas-de-impresion-membrete-y-formatos). `logoUrl` vacío = hojas sin logo.
export interface UpdateCentroPayload {
  nombre?: string;
  direccion?: string;
  zonaHoraria?: string; // IANA, p. ej. America/Puerto_Rico
  logoUrl?: string;
  activo?: boolean;
  // Born in English (cmr-be #744): channels that claim a patient with no owner. Never "frontdesk" (400).
  portfolioClaimChannels?: ("callcenter" | "webhook" | "ia")[];
}

export function updateCenter(
  centroId: string,
  payload: UpdateCentroPayload,
): Promise<Centro> {
  return apiFetch<Centro>(
    `/centers/${centroId}`,
    { method: "PUT", body: JSON.stringify(payload) },
    centroId,
  );
}

export async function getCenters(
  page?: number,
  limit?: number,
): Promise<Centro[]> {
  const p = new URLSearchParams();
  if (page) p.set("page", String(page));
  if (limit) p.set("limit", String(limit));
  const s = p.toString();
  const res: unknown = await apiFetch(`/centers${s ? `?${s}` : ""}`);
  if (Array.isArray(res)) return res as Centro[];
  const items = (res as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as Centro[]) : [];
}

export function createCenter(payload: CreateCenterPayload): Promise<Centro> {
  return apiFetch<Centro>(`/centers`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// The principal's own centers WITH name (admin → all): the centers where they hold a position, home
// center first (cmr-be positions-and-centers). The one source for the top-bar picker and every "my
// centers" list; the BE still answers the old `/auth/me/centers/operational` with this same list.
export async function getMyCentros(): Promise<Centro[]> {
  const res: unknown = await apiFetch(`/auth/me/centers`);
  if (Array.isArray(res)) return res as Centro[];
  const items = (res as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as Centro[]) : [];
}

// Patrón ÚNICO del selector EN la pantalla (no en el nav) para CUALQUIER dominio: «en qué centros tengo
// este permiso», con nombre. Dos llamadas por pantalla: una con el permiso de LECTURA (llenar el selector)
// y otra con el de ESCRITURA (decidir si ofrecer las acciones). NO hay endpoint por dominio. Un permiso
// inexistente responde 400 (no lista vacía) → un error de escritura no se confunde con «no puedes en
// ningún sitio». Handoff selector-de-centro-en-la-pantalla. Ver [[useCentroPantalla]].
// HUECO BE (bloqueante en v2): el controlador `mis-centros` sirve `/me/centros-donde-puedo` SOLO en v1
// (version:'1', sin alias en inglés). Bajo el prefijo /api/v2 de apiFetch esto responde 404. La tabla de
// rutas del BE ya prevé el nombre inglés `allowed-centers` y el query `permiso`→`permissionSlug`, pero el
// controlador aún no declara v2. Se deja la ruta/param en español hasta que el BE añada v2. Ver reporte.
// El v1 crudo trae los campos en español (verificado en vivo: nombre/codigo/direccion/activo/
// telefono/web/pieFactura/logoUrl), no el `Centro` en inglés que este archivo declara — sin
// mapear, `.name`/`.code`/etc. quedaban `undefined` para TODO consumidor de este hook (nunca se
// nota en un selector chico, pero sí en una card que pinta el nombre como título). No se renombra
// nada del contrato v1 en sí (regla 6, api-ingles/v1): esto normaliza la RESPUESTA de esta única
// función hacia el tipo `Centro` que ella misma ya declaraba y que sus llamadores ya asumen.
interface CentroCrudoV1 {
  id: string;
  nombre: string;
  codigo: string;
  direccion?: string | null;
  activo?: boolean;
  nombreLegal?: string | null;
  nombreComercial?: string | null;
  registroFiscal?: string | null;
  registroFiscalLabel?: string | null;
  telefono?: string | null;
  direccionFiscal?: string | null;
  zip?: string | null;
  web?: string | null;
  pieFactura?: string | null;
  logoUrl?: string | null;
  frontdeskAutopresente?: boolean | null;
}

function centroDeV1(c: CentroCrudoV1): Centro {
  return {
    id: c.id,
    name: c.nombre,
    code: c.codigo,
    address: c.direccion ?? null,
    active: c.activo,
    legalName: c.nombreLegal ?? null,
    tradeName: c.nombreComercial ?? null,
    taxRegistration: c.registroFiscal ?? null,
    taxRegistrationLabel: c.registroFiscalLabel ?? null,
    phone: c.telefono ?? null,
    taxAddress: c.direccionFiscal ?? null,
    zipCode: c.zip ?? null,
    website: c.web ?? null,
    invoiceFooter: c.pieFactura ?? null,
    logoUrl: c.logoUrl ?? null,
    frontdeskAutoPresent: c.frontdeskAutopresente ?? null,
  };
}

export async function getCentrosDondePuedo(permiso: string): Promise<Centro[]> {
  const res: unknown = await apiFetchV1(`/me/centros-donde-puedo?permiso=${encodeURIComponent(permiso)}`);
  const items = Array.isArray(res) ? res : ((res as { items?: unknown } | null)?.items ?? []);
  return Array.isArray(items) ? (items as CentroCrudoV1[]).map(centroDeV1) : [];
}
