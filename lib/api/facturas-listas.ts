import type { Paginated } from "./types";
import type { CenterChoice } from "@/lib/clinic-read-scope";
import type { Devolucion, ListFacturasParams } from "./facturas";
import { apiFetch, apiFetchPaged, apiFetchEnvelope, oneCenterPath, tenantOf } from "./client";

// The billing LIST reads, moved out of facturas.ts (size ceiling). They read every clinic where the
// person holds `factura.read` (cmr-be clinic-read-scope): `choice` null = all of them, a list = the
// clinic filter's ticked ones, a string = one picked clinic (it also forces X-Tenant-ID). Each row
// carries its own `clinicId`/`clinicName`: actions on a row use the ROW's clinic.

// Metadata-driven invoice list (GET /invoices/board): columns RESOLVED by the BE
// (fac_numero/fac_fecha/fac_paciente/fac_medico/fac_estado/fac_total/fac_medio/fac_acciones) + rows with
// those values already resolved (patient name, etc.), unlike GET /invoices (raw entity).
// `columns`/`rows` are OPAQUE bags: the BE translates the KEYS (columnas→columns/filas→rows) but not
// their CONTENT, so a column's internal keys (clave/rol/tipo) stay in Spanish on purpose (board engine).
export interface FacturaTableroColumna {
  clave: string;
  labelKey: string;
  rol?: string | null;
  // Inline-editable columns (fac_medico/fac_usuario): the BE declares them select with writeBinding
  // (factura.medicoId / factura.usuarioId) and optionsSource; the row brings `<clave>__valor` = the raw id.
  // Written through PUT /invoices/:id/header.
  tipo?: string;
  editable?: boolean;
  render?: { writeBinding?: string; optionsSource?: string; [k: string]: unknown } | null;
}
export type FacturaTableroFila = { id: string; clinicId?: string | null; clinicName?: string | null } & Record<string, unknown>;
export interface FacturaTablero {
  columns: FacturaTableroColumna[];
  rows: FacturaTableroFila[];
}
export async function getFacturasTablero(
  params: ListFacturasParams = {},
  choice?: CenterChoice,
): Promise<FacturaTablero> {
  const { page = 1, limit = 20, q, record, ...rest } = params;
  const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (q?.trim()) sp.set("q", q.trim());
  if (record?.trim()) sp.set("medicalRecordNumber", record.trim());
  for (const [k, v] of Object.entries(rest)) if (v) sp.set(k, String(v));
  return apiFetch<FacturaTablero>(await oneCenterPath(`/invoices/board?${sp.toString()}`, choice), {}, tenantOf(choice));
}

// Summary of the filtered RANGE (server total, not the page's), from the `meta.resumen` of GET
// /invoices + the total row count from `meta.pagination`. Same filters as the list, and it sums the
// SAME clinics as the rows. `meta` is an OPAQUE bag: its keys stay in Spanish. cmr-be #880, handoff
// resumen-de-pagos-en-la-lista-de-facturas: everything but `total` is over LIVE invoices only (no
// drafts, no voided) — `anuladas` is its own count, apart from the rest.
export interface FacturaFormaPagoResumen {
  formaPagoId: string;
  nombre: string;
  facturas: number;
  pagos: number;
  monto: number;
}
export interface FacturasResumen {
  facturas: number;
  importe: number;
  pagado: number;
  pendiente: number;
  pagadas: number;
  parciales: number;
  sinPago: number;
  exentas: number;
  anuladas: number;
  cobradas: number;
  porFormaDePago: FacturaFormaPagoResumen[];
  total: number; // raw row count in the range (meta.pagination.total): drafts and voided included
}
export async function getFacturasResumen(
  params: ListFacturasParams = {},
  choice?: CenterChoice,
): Promise<FacturasResumen> {
  const { q, record } = params;
  // limit=1: only the meta (summary + total) matters — page/limit from params are ignored on purpose.
  const sp = new URLSearchParams({ page: "1", limit: "1" });
  if (q?.trim()) sp.set("q", q.trim());
  if (record?.trim()) sp.set("medicalRecordNumber", record.trim());
  for (const [k, v] of Object.entries(params)) {
    if (k === "page" || k === "limit" || k === "q" || k === "record") continue;
    if (v) sp.set(k, String(v));
  }
  const env = await apiFetchEnvelope<unknown>(await oneCenterPath(`/invoices?${sp.toString()}`, choice), {}, tenantOf(choice));
  const r = env.meta.resumen;
  const n = (v: number | undefined) => Number(v ?? 0);
  return {
    facturas: n(r?.facturas),
    importe: n(r?.importe),
    pagado: n(r?.pagado),
    pendiente: n(r?.pendiente),
    pagadas: n(r?.pagadas),
    parciales: n(r?.parciales),
    sinPago: n(r?.sinPago),
    exentas: n(r?.exentas),
    anuladas: n(r?.anuladas),
    cobradas: n(r?.cobradas),
    porFormaDePago: (r?.porFormaDePago ?? []).map((p) => ({
      formaPagoId: String(p.formaPagoId),
      nombre: p.nombre,
      facturas: n(p.facturas),
      pagos: n(p.pagos),
      monto: n(p.monto),
    })),
    total: n(env.meta.pagination?.total),
  };
}

// Filter options NARROWED to who/what actually has invoices in this range (cmr-be #881, handoff
// filtros-solo-con-lo-que-hay): the list's Usuario/Médico/Referido/Estado selectors stop offering
// someone with zero invoices here, and show the count next to the name. Same filters as the list
// (desde/hasta/contexto are the BE's own Spanish param names on this one endpoint, unlike the rest of
// /invoices which is English); re-fetched on every range/clinic/tab change.
export interface FacturaFilterOption {
  id: string;
  name: string | null;
  invoices: number;
}
export interface FacturaFilterStatusOption {
  status: string;
  invoices: number;
}
export interface FacturasFilterOptions {
  users: FacturaFilterOption[];
  doctors: FacturaFilterOption[];
  sources: FacturaFilterOption[];
  statuses: FacturaFilterStatusOption[];
}
export async function getFacturasFilterOptions(
  params: { desde?: string; hasta?: string; contexto: "general" | "consulta" },
  choice?: CenterChoice,
): Promise<FacturasFilterOptions> {
  const sp = new URLSearchParams({ contexto: params.contexto });
  if (params.desde) sp.set("desde", params.desde);
  if (params.hasta) sp.set("hasta", params.hasta);
  return apiFetch<FacturasFilterOptions>(
    await oneCenterPath(`/billing/reports/filter-options?${sp.toString()}`, choice),
    {},
    tenantOf(choice),
  );
}

// GLOBAL refund list, paged + filters. Each row = DevolucionEntity (invoiceNumber included) with its
// clinic (`clinicId`, `clinicName`).
export interface ListDevolucionesParams {
  page?: number;
  limit?: number;
  q?: string; // invoice number
  status?: string; // activa|anulada
  from?: string;
  to?: string;
  context?: "general" | "consulta"; // by the refund's invoice type
}
export async function listDevoluciones(
  params: ListDevolucionesParams = {},
  choice?: CenterChoice,
): Promise<Paginated<Devolucion>> {
  const { page = 1, limit = 20, q, status, from, to, context } = params;
  const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (q?.trim()) sp.set("q", q.trim());
  if (status) sp.set("status", status);
  if (from) sp.set("from", from);
  if (to) sp.set("to", to);
  if (context) sp.set("context", context);
  return apiFetchPaged<Devolucion>(await oneCenterPath(`/billing/refunds?${sp.toString()}`, choice), {}, tenantOf(choice));
}
