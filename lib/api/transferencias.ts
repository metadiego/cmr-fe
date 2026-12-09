import type { components } from "./schema";
import { apiFetch, oneCenterPath, tenantOf } from "./client";
import type { CenterChoice } from "@/lib/clinic-read-scope";

// Transferencias de inventario entre centros con recepción/aprobación PARCIAL.
// Contrato verificado contra prod 2026-07-13 (reversible: crear→detalle→recibir/rechazar).
// States: pendiente → recibida | recibida_parcial | rechazada | cancelada | en_observacion (cmr-be #818:
// accepted with something missing, which stays reserved in the origin until it is resolved).
export type Transferencia = components["schemas"]["TransferenciaInventarioEntity"];
export type CrearTransferenciaPayload =
  components["schemas"]["CrearTransferenciaInvDto"];
export type RecibirTransferenciaPayload =
  components["schemas"]["RecibirTransferenciaInvDto"];
export type RechazarTransferenciaPayload =
  components["schemas"]["RechazarTransferenciaInvDto"];

// El item del detalle (GET :id) NO está bien tipado en OpenAPI (quirk) → tipado aquí
// verbatim de la respuesta real. OJO: `quantity` llega como string → convertir con Number().
// NOTA: `productoNombre` NO está en el mapa BE → llega en español.
export interface TransferenciaItem {
  id: string;
  transferId: string;
  productId: string;
  // Nombre resuelto por el BE en el detalle (deseable — evita depender del catálogo, que está paginado
  // y puede no traer el producto). Si no viene, el FE cae al catálogo y luego al id. Handoff
  // transferencia-boton-recibir (pieza BE).
  productoNombre?: string | null;
  lotId: string | null;
  quantity: number | string;
  receivedQuantity: number | string | null;
  // cmr-be #818, copied from the real v2 detail (2-dec-2026); numeric, may arrive as strings.
  rejectedQuantity?: number | string | null;
  missingQuantity?: number | string | null;
  lineReason?: string | null;
  lateReceivedQuantity?: number | string | null;
  lostQuantity?: number | string | null;
  resolutionReason?: string | null;
}
/** Header fields added by cmr-be #818 (real v2 detail). `receivedBy`/`observationResolvedBy` are not shown:
 *  their shape (an id or a card) is not settled yet. */
export type TransferenciaReceptionHeader = {
  stockLeftAtCreation?: boolean | null;
  receivedAt?: string | null;
  observationNote?: string | null;
  observationResolvedAt?: string | null;
  observationResolutionNote?: string | null;
};
export interface TransferenciaDetalle {
  // The BE resolves both clinic names in the detail too (detalle-de-transferencia.ts).
  // `status` also takes `en_observacion` (cmr-be #818), not yet in the generated schema.
  transfer: Omit<Transferencia, "status"> &
    TransferenciaReceptionHeader & {
      status: Transferencia["status"] | "en_observacion";
      originName?: string | null;
      destinationName?: string | null;
    };
  items: TransferenciaItem[];
}

// Centros DESTINO posibles para una transferencia: los OTROS centros activos (el propio NO aparece),
// cada uno con sus almacenes activos DENTRO (no hace falta otra llamada). Es el endpoint correcto para
// el desplegable de destino — NO `auth/me/centros` (ese es solo para el centro ACTIVO). Un destino sin
// almacén viene con `warehouses: []` (enseñar + avisar, no esconder). Perm inventario.transferir.
// Handoff transferencia-destinos.
export interface DestinoTransferencia {
  clinicId: string;
  name: string;
  warehouses: Array<{ id: string; name: string }>;
}
// `origin`: the clinic it ships from (X-Tenant-ID); undefined = the working clinic.
export function getDestinosTransferencia(origin?: string): Promise<DestinoTransferencia[]> {
  return apiFetch<DestinoTransferencia[]>(`/inventory/transfers/destinations`, {}, origin);
}

// Pending transfers with either end in a clinic where the person holds inventario.read (clinic-read-scope;
// `choice` null = all of them, ids = only those). No clinic names here: resolve them in the FE.
export async function listTransferenciasPendientes(choice: CenterChoice = null): Promise<Transferencia[]> {
  return apiFetch<Transferencia[]>(await oneCenterPath(`/inventory/transfers/pending`, choice), undefined, tenantOf(choice));
}

// HISTORIAL: todas las transferencias del centro (enviadas + recibidas), recientes primero (tope 200),
// con los dos nombres YA resueltos (no en la entity → aquí se extiende el tipo). Filtros opcionales por
// estado y dirección. Perm inventario.read. Handoff historial-transferencias.
// OJO: el param `address` es la DIRECCIÓN del historial (enviadas/recibidas); en el mapa BE global
// `direccion` → `address`, por eso la query usa `address` aunque semánticamente sea "direction".
export interface TransferenciaHistorial extends Transferencia {
  originName?: string | null;
  destinationName?: string | null;
}
// `choice`: as in listTransferenciasPendientes; `address` is relative to the clinics read.
export async function listTransferencias(
  params: { status?: string; address?: "enviadas" | "recibidas" } = {},
  choice: CenterChoice = null,
): Promise<TransferenciaHistorial[]> {
  const sp = new URLSearchParams();
  if (params.status) sp.set("status", params.status);
  if (params.address) sp.set("address", params.address);
  const qs = sp.toString();
  return apiFetch<TransferenciaHistorial[]>(
    await oneCenterPath(`/inventory/transfers${qs ? `?${qs}` : ""}`, choice),
    undefined,
    tenantOf(choice),
  );
}
export function getTransferencia(id: string): Promise<TransferenciaDetalle> {
  return apiFetch<TransferenciaDetalle>(`/inventory/transfers/${id}`);
}
// Sent from the ORIGIN clinic (X-Tenant-ID = `payload.sourceClinicId`): the permission is checked there.
export function crearTransferencia(
  payload: CrearTransferenciaPayload,
): Promise<Transferencia> {
  return apiFetch<Transferencia>(`/inventory/transfers`, {
    method: "POST",
    body: JSON.stringify(payload),
  }, payload.sourceClinicId || undefined);
}
// Recibir/Aprobar — SOLO el centro DESTINO (el BE responde 403 si no). `items` omitido =
// recepción TOTAL; con items = parcial (0 ≤ recibida ≤ enviada). politicaRemanente default devolver_origen.
// cmr-be #818: per line received + rejected (reason) and an observation note when something is missing
// (lib/inventario/transfer-reception.ts builds it). Sent to the DESTINATION clinic (`tenant`).
export type ReceivePayload = {
  items: { itemId: string; receivedQuantity: number; rejectedQuantity?: number; reason?: string }[];
  observationNote?: string;
};
export function recibirTransferencia(
  id: string,
  payload: RecibirTransferenciaPayload | ReceivePayload,
  tenant?: string,
): Promise<Transferencia> {
  return apiFetch<Transferencia>(`/inventory/transfers/${id}/receive`, {
    method: "POST",
    body: JSON.stringify(payload),
  }, tenant);
}
// cmr-be #818: close an `en_observacion` transfer: late arrivals move now, losses are written off in the
// origin (reason), the rest is released. Destination clinic, inventory.receive there.
export type ResolvePayload = {
  items: { itemId: string; lateReceivedQuantity: number; lostQuantity: number; reason?: string }[];
  resolutionNote: string;
};
export function resolverTransferencia(id: string, payload: ResolvePayload, tenant?: string): Promise<Transferencia> {
  return apiFetch<Transferencia>(`/inventory/transfers/${id}/resolve`, {
    method: "POST",
    body: JSON.stringify(payload),
  }, tenant);
}
// `tenant`: the DESTINATION clinic when answered from the inbox (the top bar may show another one).
export function rechazarTransferencia(
  id: string,
  payload: RechazarTransferenciaPayload,
  tenant?: string,
): Promise<Transferencia> {
  return apiFetch<Transferencia>(`/inventory/transfers/${id}/reject`, {
    method: "POST",
    body: JSON.stringify(payload),
  }, tenant);
}
// The ORIGIN cancels a pending stock transfer between centers (cmr-be #815, inventory.transfer there): the
// stock goes back to the source warehouse. Reason required.
export function cancelarTransferencia(id: string, reason: string, tenant?: string): Promise<Transferencia> {
  return apiFetch<Transferencia>(`/inventory/transfers/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  }, tenant);
}
