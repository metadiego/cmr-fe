import type { components } from "./schema";
import type { Paginated } from "./types";
import { apiFetch, apiFetchPaged } from "./client";

// Facturación (BE PR #39+). Tenant-scoped: pasar centroId (X-Tenant-ID) en escrituras.
export type Factura = components["schemas"]["FacturaEntity"] & { courtesyReasonId?: string | null; courtesyNote?: string | null }; // cmr-be #868/#870, hand-added
// Derived per line since cmr-be #650 (not in the OpenAPI yet, copied from the real v2 answer for S243352):
// what the active refunds took and what is still refundable (net of delivered/returned/transferred).
export type FacturaItem = components["schemas"]["FacturaItemEntity"] & {
  refundedQuantity?: number | null;
  refundedSessions?: number | null;
  refundableQuantity?: number | null;
  refundableSessions?: number | null;
};
export type Producto = components["schemas"]["ProductoEntity"];
export type FormaPago = components["schemas"]["FormaPagoEntity"];
// `meta` sale como Record<string,never> en OpenAPI (quirk) → lo tipamos usable: NÚMERO para multiplicador/
// informativo (áreas, días…) y STRING para los select de captura (zona = rodilla|codo|cadera|hombro…).
export type AgregarItemPayload = Omit<components["schemas"]["AgregarItemDto"], "meta"> & {
  meta?: Record<string, number | string>;
};
export type RegistrarPagoPayload = components["schemas"]["RegistrarPagoDto"];
export type DescuentoGlobalPayload = components["schemas"]["DescuentoGlobalDto"];
export type CrearFacturaPayload = components["schemas"]["CreateFacturaDto"];
// `userId` YA lo acepta el BE en PUT /invoices/:id/header (verificado 18-ago; corrige el usuario
// responsable — quién creó el borrador / quién cobró la emitida). El schema generado aún no lo refleja
// (drift pendiente de gen:api). Handoff HANDOFF-usuario-de-la-factura-y-ventas-por-usuario.
export type EditarCabeceraPayload = components["schemas"]["EditarCabeceraDto"] & {
  userId?: string | null;
};
export type DescuentosGrupoPayload = components["schemas"]["DescuentosGrupoDto"];
export type SetExentoPayload = components["schemas"]["SetExentoDto"];

// Bloque fiscal por sucursal, proyectado en la factura (getById) y en
// GET /centers/:id/tax-details. Configurable/multi-tenant; campos null = sin dato.
export type FacturaEmpresa = {
  legalName: string | null;
  tradeName: string | null;
  taxRegistration: string | null;
  taxRegistrationLabel: string | null;
  phone: string | null;
  address: string | null;
  sucursal: string | null; // BE aún NO traduce esta clave (no está en el mapa api-ingles)
  invoiceFooter: string | null; // pie de EMITIDA (factura)
  quoteFooter: string | null; // pie de BORRADOR (presupuesto) — BE PR #157
  email: string | null; // correo del centro para el encabezado
  website: string | null;
  logoUrl: string | null;
};

export type FacturaPago = {
  id?: string;
  paymentMethodId?: string | null;
  formaPagoNombre?: string | null; // ya resuelto por el BE. OJO: clave NO está en el mapa api-ingles (sigue en español)
  paymentMethodName?: string | null; // what v2 actually sends instead (verified live 19-nov)
  // Who charged it (staff id / name): only once the BE projects them; absent today (19-nov). Handoff
  // cambiar-usuario-de-pago-y-devolucion.
  userId?: string | null;
  userName?: string | null;
  amount: number;
  reference?: string | null;
  type?: "pago" | "reembolso" | string; // pago = abono de la factura; reembolso = de una devolución
  refundId?: string | null; // liga el reembolso a su devolución (solo type=reembolso)
  date?: string | null;
  // BE PR #582-583 (handoff .personal/handoff-bloqueo-dias-pasados.md): anular/corregir este pago
  // concreto tocaría el cuadre de un día pasado ya firmado — deshabilitar aunque la factura sea de hoy.
  pastDayLocked?: boolean;
};

// Factura + líneas + proyección enriquecida de GET /invoices/:id (patient/doctor/empresa/payments/emisor…).
// createdBy/issuedBy (PR #82) se sobreescriben a {id,name}. empresa/emisor/emitidaEn/esLlave/componentes NO
// están en el mapa api-ingles (quedan en español; su contenido sí se traduce por recursión).
export type FacturaConItems = Omit<Factura, "createdBy" | "issuedBy"> & {
  items?: FacturaItem[];
  /** Derived refund state (cmr-be #650): a refund leaves `status` alone, so read refunds from here.
   *  Not in the OpenAPI yet; see lib/factura/refund-status.ts. */
  refundStatus?: "none" | "partial" | "full";
  /** Σ of the active refunds. */
  refundedAmount?: number;
  /** total − refunded, never negative: the money cap of a new refund (cmr-be #651). */
  refundableAmount?: number;
  /** Refunded money no line explains (a legacy refund without lines). */
  unallocatedRefundedAmount?: number;
  patient?: {
    firstName?: string;
    lastName?: string | null;
    displayName?: string | null; // compuesto por el BE (apellido primero); usar para MOSTRAR
    medicalRecordNumber?: string | null;
    documentId?: string | null;
  } | null;
  doctor?: { id?: string; name?: string } | null;
  empresa?: FacturaEmpresa | null;
  payments?: FacturaPago[];
  // `profileId` = id de /profiles (para preseleccionar el select de usuario); `esLlave` = la emitió una
  // integración, no una persona (no ofrecer corregirlo como empleado). Handoff usuario-de-la-factura.
  emisor?: { id?: string; profileId?: string | null; name?: string | null; esLlave?: boolean } | null;
  createdBy?: { id?: string; profileId?: string | null; name?: string | null; esLlave?: boolean } | null;
  // BE PR #582-583: el cuadre del día de esta factura, SI ya tiene uno (handoff
  // .personal/handoff-bloqueo-dias-pasados.md). `locked` deshabilita anular/corregir/reabrir/cambiar
  // paciente/anular factura/editar; `canModify` solo avisa (quien tiene `caja.past_day.modify`).
  pastCashDay?: { day: string; reconciled: boolean; locked: boolean; canModify: boolean } | null;
  issuedBy?: { id?: string; profileId?: string | null; name?: string | null; esLlave?: boolean } | null;
  emitidaEn?: string | null;
  displayNumber?: string | null;
  // Snapshot congelado de componentes de kit (solo facturas EMITIDAS), agrupado por invoiceItemId.
  // Alimenta la impresión DETALLADA del recibo (kit-opcionales-y-display, BE PR #84).
  componentes?: FacturaComponente[] | null;
};

// Componente de kit congelado en la factura (para el recibo detallado).
export type FacturaComponente = {
  invoiceItemId: string;
  name?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
};

// GET /invoices — listado paginado (findAll), filtrado server-side. Devuelve
// FacturaEntity cruda por fila (sin proyección de paciente); el detalle en
// /invoices/:id. `q` = nº de factura o record del paciente (verificado en prod).
export interface ListFacturasParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  patientId?: string;
  context?: "general" | "consulta"; // general excluye consultas médicas; omitido = todas (valor inválido → 400)
  // cmr-be #879, filtros-de-facturas: combinables entre sí y con fecha/centro, solo reducen resultados.
  userId?: string; doctorId?: string; sourceId?: string; // "referido" = catálogo de medios (listMedios)
  record?: string; // récord del paciente, coincidencia exacta
}
export function listFacturas(
  params: ListFacturasParams = {},
  centroId?: string,
): Promise<Paginated<Factura>> {
  const { page = 1, limit = 20, q, record, ...rest } = params;
  const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (q?.trim()) sp.set("q", q.trim());
  if (record?.trim()) sp.set("medicalRecordNumber", record.trim());
  for (const [k, v] of Object.entries(rest)) if (v) sp.set(k, String(v));
  return apiFetchPaged<Factura>(`/invoices?${sp.toString()}`, {}, centroId);
}

// Crear/obtener la factura BORRADOR de una cita (idempotente: si existe activa,
// devuelve la misma). Trae la línea de consulta del producto del tipo_cita.
export function facturarCita(citaId: string, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/appointment/${citaId}`, { method: "POST" }, centroId);
}

// «Nueva factura» (cmr-be #862): ANOTHER consultation invoice for the same visit, always a new draft (not
// idempotent: two clicks = two invoices), tied to the appointment with isAdditional. 409
// INVOICE_ADDITIONAL_NEEDS_MAIN (invoice.additional.needsMain) while the visit has no main invoice.
export function nuevaFacturaAdicional(citaId: string, centroId?: string, body?: { productId?: string; notes?: string }): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/appointment/${citaId}/additional`, { method: "POST", body: JSON.stringify(body ?? {}) }, centroId);
}

// POS GENERAL: crear un borrador desde un paciente (sin cita). El catálogo será el general
// (sin `context`). El borrador no toca stock hasta emitir.
export function crearFactura(payload: CrearFacturaPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}

// Búsqueda de paciente para el POS (nombre/record/doc). Devuelve entidades de paciente.
export type PacienteBusqueda = components["schemas"]["PacienteEntity"] & { displayName?: string | null };
export function buscarPaciente(q: string, centroId?: string): Promise<PacienteBusqueda[]> {
  return apiFetch<PacienteBusqueda[]>(
    `/invoices/search-patient?q=${encodeURIComponent(q)}`,
    {},
    centroId,
  );
}

// Descuentos nivel 2 (por grupo/categoría) y exento de cabecera (nivel factura).
export function setDescuentosGrupo(facturaId: string, payload: DescuentosGrupoPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/group-discounts`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}
export function setExento(facturaId: string, payload: SetExentoPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/exempt`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}

// Corregir el paciente de un BORRADOR (sin borrar). Solo estado borrador.
export function cambiarPacienteFactura(facturaId: string, pacienteId: string, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/patient`, { method: "PUT", body: JSON.stringify({ patientId: pacienteId }) }, centroId);
}
// Editar la CABECERA completa de un BORRADOR sin descartar (BE PR #80): paciente/médico/medio/tercero.
// Campo ausente = no tocar; `null` = limpiar (médico/medio/facturarA*). Solo estado borrador (400 si no).
// Devuelve la factura proyectada (misma shape que getById).
export function editarCabeceraFactura(facturaId: string, payload: EditarCabeceraPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/header`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}
// Descartar un BORRADOR (borra factura + líneas; 204). 400 si ya emitida.
export function descartarFactura(facturaId: string, centroId?: string): Promise<void> {
  return apiFetch<void>(`/invoices/${facturaId}`, { method: "DELETE" }, centroId);
}

// Regenerar disponibilidad de una factura EMITIDA (reparar tras corregir la config del kit): recalcula las
// terapias que el kit debe dar y AÑADE solo las que falten (no toca lo ya existente ni entregado; idempotente;
// 400 FACTURA_NO_EMITIDA si no está emitida). `sugerencias` = componentes entregados SIN servicio anclado
// (pista, no fallo). Peligroso → RBAC factura.reparar. Contrato: HANDOFF-regenerar-disponibilidad (BE #246/#247).
// `creados`/`detalle`/`sugerencias` NO están en el mapa api-ingles → el BE las deja en español (contenido sí traducido).
export type RegenerarDisponibilidad = {
  creados: number;
  detalle: { sku?: string | null; sessions?: number | null }[];
  sugerencias: { productId?: string | null; sku?: string | null; reason?: string | null }[];
};
export function regenerarDisponibilidad(facturaId: string, centroId?: string): Promise<RegenerarDisponibilidad> {
  return apiFetch<RegenerarDisponibilidad>(`/invoices/${facturaId}/regenerate-availability`, { method: "POST" }, centroId);
}

// Proyección del catálogo facturable: producto + precio resuelto por centro + gravado (default IVU).
// `unitsPerContainer` (de NTPRODUCTOS.CapsulasXUni) y `treatmentDays` (por producto) vienen ya en
// ProductoEntity (BE en prod) y alimentan el autocálculo Dosis→Cantidad del POS. null → cantidad manual.
export type CatalogoProducto = Producto & {
  price?: number | null;
  presentationId?: string | null;
};

export function getFactura(id: string, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${id}`, {}, centroId);
}

// «Lo que suma el paciente hoy» — para cobrar sin calculadora cuando arma varias facturas por separado
// (láser/suero/productos). El BE devuelve el resumen YA SUMADO (por `neto`, que descuenta devoluciones);
// NO sumar los `total` a mano (mezcla departamentos y no baja lo devuelto). Solo facturación general (las
// consultas son otro departamento). Sin from/to = hoy. Handoff resumen-de-facturas-del-paciente.
// Varias claves de este resumen (referencia→reference, estado→status, facturas→invoices están en el mapa;
// conceptoLabelKeys/devuelto/neto/cobrado/pendiente/cuenta/total* NO → siguen en español).
// CÓMO se pagó (handoff resumen-del-paciente-como-se-pago). ResumenPago = un movimiento de una factura (type "pago"/"reembolso"); ResumenFormaPago = consolidado del rango. Anulados no llegan.
export type ResumenPago = { paymentMethodId: string; paymentMethodKey: string | null; labelKey: string | null; name: string | null; amount: number; type: string; reference: string | null };
export type ResumenFormaPago = { paymentMethodId: string; paymentMethodKey: string | null; labelKey: string | null; name: string | null; amount: number };
export interface ResumenFacturaFila {
  id: string;
  reference: string; // nº emitida, nº presupuesto si borrador, o «borrador» — un solo campo, no decidir en el FE
  status: string;
  conceptoLabelKeys: string[]; // claves i18n: grupo.laser, grupo.productos, factura.sin_lineas, factura.sin_grupo
  total: number;
  devuelto: number;
  neto: number; // LO QUE SUMA (total − devuelto)
  cobrado: number;
  pendiente: number;
  cuenta: boolean; // false = se ve pero NO suma (anuladas)
  payments?: ResumenPago[]; // opcional: tolerante si el BE aún no lo manda. Handoff resumen-del-paciente-como-se-pago
}
export interface ResumenPaciente {
  patientId: string;
  from?: string;
  to?: string;
  invoices: ResumenFacturaFila[];
  totalGeneral: number;
  totalDevuelto: number;
  totalCobrado: number;
  totalPendiente: number;
  anuladasExcluidas: number;
  paymentMethods?: ResumenFormaPago[]; // consolidado del rango, de mayor a menor. Handoff resumen-del-paciente-como-se-pago
}
export function getResumenPaciente(
  pacienteId: string,
  opts?: { from?: string; to?: string },
  centroId?: string,
): Promise<ResumenPaciente> {
  const sp = new URLSearchParams({ patientId: pacienteId });
  if (opts?.from) sp.set("from", opts.from);
  if (opts?.to) sp.set("to", opts.to);
  return apiFetch<ResumenPaciente>(`/invoices/patient-summary?${sp.toString()}`, {}, centroId);
}

// Certificación de gastos (legado): lo que el paciente GASTÓ de verdad en un rango (devoluciones ya
// restadas). El concepto es el GRUPO de facturación (dato, no código); el nombre se pinta con su
// `labelKey`. Entran consulta + facturación general. `cuadre.cuadra===false` NO debe pasar; si pasa,
// NO se imprime. Keys en español (envelope opaco, fuera del mapa inglés). BE: GET
// /invoices/expenses-certificate?patientId=&desde=&hasta=. Handoff ficha-del-paciente-hub-y-certificacion-de-gastos.
// La RESPUESTA SÍ se englishifica (verificado live 1-oct): patient/from/to/refunds/reconciliation, conceptos
// con slug/refunds/invoices. Antes el tipo estaba en español y el nombre del paciente salía en blanco.
// Línea de una factura dentro de un concepto (cmr-be PR #496): para "sin_clasificar" es lo único que
// dice QUÉ compró el paciente, no solo el monto agregado.
export interface CertificacionConceptoLinea {
  invoiceItemId: string;
  productId: string;
  description: string;
  amount: number;
}
export interface CertificacionConceptoFactura {
  invoiceId: string;
  number: string;
  date: string;
  amount: number;
  lines: CertificacionConceptoLinea[];
}
export interface CertificacionConcepto {
  grupoId: string;
  slug: string;
  labelKey: string;
  total: number;
  refunds: number;
  invoices: number;
  detail?: CertificacionConceptoFactura[];
}
export interface CertificacionGastos {
  patient: { id: string; name: string; medicalRecordNumber?: string | null; documentId?: string | null };
  from: string;
  to: string;
  conceptos: CertificacionConcepto[];
  total: number;
  refunds: number;
  reconciliation: { totalFacturas: number; totalDesglose: number; difference: number; cuadra: boolean };
}
export function getCertificacionGastos(
  pacienteId: string,
  desde: string,
  hasta: string,
  centroId?: string,
): Promise<CertificacionGastos> {
  const sp = new URLSearchParams({ patientId: pacienteId, desde, hasta });
  return apiFetch<CertificacionGastos>(`/invoices/expenses-certificate?${sp.toString()}`, {}, centroId);
}

// Catálogo facturable (productos/servicios) para agregar líneas.
// `context='consulta'` → el BE restringe a los productos de los tipos de cita activos (Consulta,
// Seguimiento): una factura de consulta médica no ofrece el catálogo físico completo.
export function getCatalogoFacturacion(
  centroId?: string,
  context?: string,
): Promise<Producto[]> {
  const qs = context ? `?context=${encodeURIComponent(context)}` : "";
  return apiFetch<Producto[]>(`/invoices/catalog${qs}`, {}, centroId);
}

export function agregarItem(facturaId: string, payload: AgregarItemPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/items`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}

export function actualizarItem(facturaId: string, itemId: string, payload: Partial<AgregarItemPayload>, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/items/${itemId}`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}

export function eliminarItem(facturaId: string, itemId: string, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/items/${itemId}`, { method: "DELETE" }, centroId);
}

// Kits con componentes OPCIONALES (BE PR #84): el cajero incluye/excluye por línea y el BE re-precifica.
// La respuesta del GET no está tipada en swagger → shape del handoff (kit-opcionales-y-display).
// `incluido` NO está en el mapa api-ingles → el BE lo deja en español; el resto se traduce.
export interface ItemOpcional {
  componentId: string;
  name: string;
  quantity: number;
  incrementalPrice: number;
  incluido: boolean;
}
export function getItemOpcionales(facturaId: string, itemId: string, centroId?: string): Promise<ItemOpcional[]> {
  return apiFetch<ItemOpcional[]>(`/invoices/${facturaId}/items/${itemId}/optional-items`, {}, centroId);
}
// BE #574: adds an optional left out of a kit line of an ISSUED invoice, without changing the amount.
// Guarded by the 428 shield (invoice.kit.add_component), answered by the shared confirm dialog. The body
// keeps `componenteId` as the DTO names it. 201 → { invoice, added: [{ sku, sessions }] }.
export interface AddKitComponentResult {
  invoice: FacturaConItems;
  added: { sku: string; sessions: number }[];
}
export function addKitComponent(
  facturaId: string,
  itemId: string,
  payload: { componenteId: string; reason: string },
  centroId?: string,
): Promise<AddKitComponentResult> {
  return apiFetch<AddKitComponentResult>(
    `/invoices/${facturaId}/items/${itemId}/add-component`,
    { method: "POST", body: JSON.stringify(payload) },
    centroId,
  );
}
// incluidos = ids de componentes que quedan marcados. El BE re-precifica la línea (base + Σ incluidos)
// y recomputa los totales; devuelve la factura proyectada (total en vivo). La clave `incluidos` NO está en
// el mapa api-ingles → se envía tal cual (el BE no la traduce y el DTO la espera en español).
export function setItemOpcionales(facturaId: string, itemId: string, incluidos: string[], centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(
    `/invoices/${facturaId}/items/${itemId}/optional-items`,
    { method: "PUT", body: JSON.stringify({ incluidos }) },
    centroId,
  );
}

// Personalizar un KIT en la factura (BE PR #293): cambiar cantidad / quitar / AGREGAR componentes de un
// producto compuesto SOLO en ESTA línea, sin tocar la receta general. Se manda la LISTA FINAL completa:
// lo ausente se interpreta como quitado (menos PEMF = menos disponibilidad en frontdesk). Agregar exige
// el permiso fino `factura.kit_agregar` (el BE lo valida). `componentes`/`multipliers` (áreas×días) NO
// están en el mapa api-ingles → se envían tal cual; con `multipliers` el BE recalcula `quantity` =
// áreas × días ÷ kits, o 400 KIT_MULTIPLIERS_INVALID.
export function personalizarKit(
  facturaId: string,
  itemId: string,
  componentes: { productId: string; quantity: number; multipliers?: Record<string, number> }[],
  centroId?: string,
): Promise<FacturaItem> {
  return apiFetch<FacturaItem>(
    `/invoices/${facturaId}/items/${itemId}/kit`,
    { method: "PUT", body: JSON.stringify({ componentes }) },
    centroId,
  );
}

export function setDescuentoGlobal(facturaId: string, payload: DescuentoGlobalPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/global-discount`, { method: "PUT", body: JSON.stringify(payload) }, centroId);
}

// Envío/flete: monto de cabecera que el BE SUMA al total DESPUÉS del impuesto (como legacy monto_flete).
// Solo en borrador; permiso factura.update. Devuelve la factura con totales recomputados (el BE manda; el
// FE no recalcula). 0 = sin envío. Gravado o no lo decide config por centro `facturacion.envioGravado`.
export type SetEnvioPayload = components["schemas"]["SetEnvioDto"];
export function setEnvio(facturaId: string, monto: number, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/shipping`, { method: "PUT", body: JSON.stringify({ amount: monto }) }, centroId);
}

// Issue the draft. `date` (backwards only) moves a REOPENED invoice; see components/facturacion/issue-button.
export function emitirFactura(facturaId: string, centroId?: string, date?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/issue`, { method: "POST", ...(date && { body: JSON.stringify({ date }) }) }, centroId);
}

// Imprimir = EMITIR si procede (BE, desplegado). Un borrador SALDADO se emite (número/fecha definitivos,
// entra al cuadre) y `emitida:true`; un borrador SIN cobrar NO se emite pero NO bloquea la impresión
// (`emitida:false`, `motivo:"factura.no_emitida_pendiente_pago"`, `pendiente` con lo que falta); ya
// emitida/anulada/devuelta no hace nada (idempotente). El FE llama esto ANTES de window.print(), refresca
// con la factura devuelta y, si emitida=false con motivo, lo muestra como AVISO (no error): imprimir es
// válido igual. Handoff HANDOFF-vitales-en-atencion-e-imprimir-emite.
// El BE traduce las claves del mapa (factura→invoice, motivo→reason, numeroPresupuesto→quoteNumber) pero
// deja en español las que no están (emitida, pendiente, saldo, documento).
export interface ImprimirFacturaResult {
  invoice: FacturaConItems;
  emitida: boolean;
  reason?: string | null;
  pendiente?: { saldo?: number; paidAmount?: number; total?: number } | null;
  // Qué documento es el papel: "presupuesto" (borrador con saldo → NO emite, NO consume correlativo de
  // factura; trae `quoteNumber`) o "factura" (saldado/cortesía → emitida). El nº de presupuesto se
  // asigna la 1ª vez y se reusa al reimprimir. Handoff imprimir-presupuesto-cuando-no-esta-cobrada.
  documento?: "presupuesto" | "factura" | string;
  quoteNumber?: string | null;
}
export function imprimirFactura(facturaId: string, centroId?: string): Promise<ImprimirFacturaResult> {
  return apiFetch<ImprimirFacturaResult>(`/invoices/${facturaId}/print`, { method: "POST" }, centroId);
}

// Anular una factura emitida (RBAC factura.anular; motivo obligatorio). El BE sella
// actor/fecha. La ventana "mismo día" es configurable en el BE.
export function anularFactura(facturaId: string, motivo: string, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(
    `/invoices/${facturaId}/void`,
    { method: "POST", body: JSON.stringify({ reason: motivo }) },
    centroId,
  );
}

export function getFormasPago(centroId?: string): Promise<FormaPago[]> {
  return apiFetch<FormaPago[]>(`/billing/payment-methods`, {}, centroId);
}
// The catalog's CRUD (admin): create, edit (name, isCash, carriesMoney, active) and deactivate — never
// deleted, past payments point at it. BE #564 adds carriesMoney («Lleva dinero»).
export function crearFormaPago(payload: components["schemas"]["CreateFormaPagoDto"]): Promise<FormaPago> {
  return apiFetch<FormaPago>(`/billing/payment-methods`, { method: "POST", body: JSON.stringify(payload) });
}
export function actualizarFormaPago(id: string, payload: components["schemas"]["UpdateFormaPagoDto"]): Promise<FormaPago> {
  return apiFetch<FormaPago>(`/billing/payment-methods/${id}`, { method: "PUT", body: JSON.stringify(payload) });
}
export function desactivarFormaPago(id: string): Promise<unknown> {
  return apiFetch(`/billing/payment-methods/${id}`, { method: "DELETE" });
}

// Enviar la factura por email (BE PR #106). Sin `email` usa el del paciente (400 si no hay ninguno).
// RBAC notificaciones.create. El DTO no está tipado en swagger → shape del handoff.
export function emailFactura(facturaId: string, payload: { email?: string; body?: string }, centroId?: string): Promise<unknown> {
  return apiFetch(`/invoices/${facturaId}/email`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}

// ---- Devoluciones (BE PR #102) ---------------------------------------------
// Una factura EMITIDA puede tener varias devoluciones (append-only, no bloqueante).
// Anular (mismo día, error) ≠ Devolver (día siguiente/24h). El actor lo sella el BE (RequestContext).
// displayNumber = correlativo PROPIO de la devolución (p. ej. "D-000001"), secuencia independiente de
// facturas (BE PR #113). Lo proyecta el BE en la lista/detalle aunque no esté en la entidad base.
export type Devolucion = components["schemas"]["DevolucionEntity"] & { displayNumber?: string | null; clinicName?: string | null; patientId?: string | null; patientName?: string | null; medicalRecordNumber?: string | null };
export type DevolverPayload = components["schemas"]["DevolverDto"];

// Recibo PROPIO de una devolución (documento "Devolución #D-000001", no la factura). El BE no tipó la
// respuesta en Swagger (Record<string,never>) → tipamos aquí la forma verificada en vivo. Los ítems traen
// `invoiceItemId` (para resolver el nombre desde la factura de origen) pero no el nombre del producto.
export type ReciboDevolucionItem = {
  invoiceItemId: string;
  productId: string;
  quantity: number;
  sessions: number;
  amount: number; // base reembolsada (pre-impuesto)
  taxAmount: number;
};
// `tipoDocumento` y `formaReembolso` NO están en el mapa api-ingles → el BE las deja en español.
// `empresa`/`emisor` tampoco (la clave), pero su CONTENIDO se traduce por recursión.
export type ReciboDevolucion = {
  tipoDocumento: "devolucion";
  displayNumber: string;
  invoiceNumber: string | null; // referencia de origen
  date: string;
  status: string; // activa | anulada
  refundedAmount: number; // total con impuesto
  refundedTax: number;
  formaReembolso: string | null;
  // BE PR #579: una entrada por reembolso ACTIVO, cualquier cantidad (reembolso dividido en varias
  // formas) — `formaReembolso` queda de respaldo (texto ya unido) para cuando esto no venga o venga
  // vacío. `reimbursements` NO está en el mapa api-ingles porque api-ingles solo traduce CLAVES, no
  // VALORES del array — pero el nombre de la clave sí viene ya en inglés del v2, se declara tal cual.
  reimbursements?: Array<{ paymentMethodName: string; amount: number }> | null;
  reason: string | null;
  items: ReciboDevolucionItem[];
  patient: { firstName?: string; lastName?: string | null; medicalRecordNumber?: string | null; documentId?: string | null } | null;
  empresa: FacturaEmpresa | null;
  emisor: { id?: string; name?: string | null } | null;
};
export function getReciboDevolucion(
  facturaId: string,
  devolucionId: string,
  centroId?: string,
): Promise<ReciboDevolucion> {
  return apiFetch<ReciboDevolucion>(`/invoices/${facturaId}/refunds/${devolucionId}/receipt`, {}, centroId);
}

// El detalle propio de una devolución (reparar motivo/notas/reembolsos, BE PR #577) vive en su propio
// archivo, lib/api/refund-detail.ts — este ya rozaba el techo de 600 líneas.

// Registrar una devolución (total o parcial) de una factura. items = líneas a devolver.
export function devolverFactura(facturaId: string, payload: DevolverPayload, centroId?: string): Promise<FacturaConItems> {
  return apiFetch<FacturaConItems>(`/invoices/${facturaId}/refund`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}
// Devoluciones de UNA factura.
export function listDevolucionesDeFactura(facturaId: string, centroId?: string): Promise<Devolucion[]> {
  return apiFetch<Devolucion[]>(`/invoices/${facturaId}/refunds`, {}, centroId);
}
// Anular una devolución (RBAC). Motivo obligatorio; actor sellado por el BE.
export function anularDevolucion(facturaId: string, devolucionId: string, motivo: string, centroId?: string): Promise<unknown> {
  return apiFetch(`/invoices/${facturaId}/refunds/${devolucionId}/void`, { method: "POST", body: JSON.stringify({ reason: motivo }) }, centroId);
}

// Guía de timing (no bloqueante): mismo día → sugiere Anular; después → Devolver. Ambos siempre disponibles.
// Ninguna clave de esta política está en el mapa api-ingles → todas siguen en español.
export interface PoliticaDevolucion {
  accionSugerida?: "anular" | "devolver";
  mismoDia?: boolean;
  dentroVentanaAnulacion?: boolean;
  config?: Record<string, unknown>;
}
export function getPoliticaDevolucion(facturaId: string, centroId?: string): Promise<PoliticaDevolucion> {
  return apiFetch<PoliticaDevolucion>(`/invoices/${facturaId}/refund-policy`, {}, centroId);
}

// Precio base de un producto (para la política precio_base: valorar lo consumido al precio base).
export function getPrecioBase(productoId: string, centroId?: string): Promise<{ productId: string; basePrice: number }> {
  return apiFetch<{ productId: string; basePrice: number }>(
    `/invoices/base-price?productId=${encodeURIComponent(productoId)}`,
    {},
    centroId,
  );
}

export function registrarPago(facturaId: string, payload: RegistrarPagoPayload, centroId?: string): Promise<unknown> {
  return apiFetch(`/invoices/${facturaId}/payments`, { method: "POST", body: JSON.stringify(payload) }, centroId);
}

// Corrección de un pago/reembolso (append-only, auditable): anula el viejo y crea el corregido
// enlazado; recomputa la factura. Sirve tanto para pagos (type=pago) como para el reembolso de una
// devolución (type=reembolso, conserva el type). RBAC `factura.pago.anular`. Ver #112.
export type RepararPagoPayload = components["schemas"]["RepararPagoDto"];
export function repararPago(
  facturaId: string,
  pagoId: string,
  payload: RepararPagoPayload,
  centroId?: string,
): Promise<unknown> {
  return apiFetch(
    `/invoices/${facturaId}/payments/${pagoId}`,
    { method: "PUT", body: JSON.stringify(payload) },
    centroId,
  );
}

// Anula un pago mal capturado (sin reemplazo), soft/auditable. No es una devolución.
export function anularPago(
  facturaId: string,
  pagoId: string,
  motivo: string,
  centroId?: string,
): Promise<unknown> {
  return apiFetch(
    `/invoices/${facturaId}/payments/${pagoId}`,
    { method: "DELETE", body: JSON.stringify({ reason: motivo }) },
    centroId,
  );
}

// Series de numeración (SerieNumeracion + get/actualizar/establecerArranque) extraídas a
// ./facturas-series por el techo de tamaño (max-lines); se re-exportan para no tocar consumidores.
export * from "./facturas-series";
// The list reads that span clinics (invoice board, range summary, refunds) live in ./facturas-listas.
export * from "./facturas-listas";
