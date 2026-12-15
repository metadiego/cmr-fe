// El PAPEL: lo que se imprime y se le entrega a una persona. Correr: `npm test`.
//
// Este fichero existe porque el 3-sep-2026 tres defectos del documento impreso salieron probando a
// mano contra producción, con 3.692 tests del backend en verde: el nombre del paciente llegaba en
// piezas, el recibo de la devolución no decía qué se devolvió, y su número salía sin formatear.
// El armado del recibo en el FE —206 líneas— no tenía ni un test.
import test from "node:test";
import assert from "node:assert/strict";
import { buildRecibo, buildReciboDevolucion } from "./build-recibo.ts";

const EMPRESA = { nombreLegal: "MEDICINA SISTEMICA LLC", logoUrl: null } as never;

const facturaBase = {
  status: "emitida",
  displayNumber: "000325",
  emitidaEn: "2026-09-03",
  subtotal: 305.76,
  discount: 0,
  tax: 35.16,
  total: 340.92,
  paidAmount: 340.92,
  empresa: EMPRESA,
  taxes: [
    { name: "Estatal", rate: 10.5, amount: 32.1 },
    { name: "Municipal", rate: 1, amount: 3.06 },
  ],
  patient: {
    firstName: "ANA AIXA",
    lastName: "OTERO ADORNO",
    displayName: "OTERO ADORNO, ANA AIXA",
    medicalRecordNumber: "102803",
  },
  items: [
    {
      description: "NEURALGAID 300 CAPSULES",
      quantity: 2,
      unitPrice: 152.88,
      discount: 0,
      total: 305.76,
    },
  ],
} as never;

test("el nombre del paciente sale COMPUESTO por el backend, no rearmado aquí", () => {
  const r = buildRecibo(facturaBase);
  assert.equal(r.paciente.nombre, "OTERO ADORNO, ANA AIXA");
  assert.equal(r.paciente.record, "102803");
});

test("si el backend no compone el nombre, el papel no sale vacío", () => {
  const f = { ...(facturaBase as object), patient: { firstName: "ANA AIXA", lastName: "OTERO ADORNO" } } as never;
  assert.equal(buildRecibo(f).paciente.nombre, "ANA AIXA OTERO ADORNO");
});

test("sin paciente no se imprime «null» ni «undefined»", () => {
  const f = { ...(facturaBase as object), patient: null } as never;
  assert.equal(buildRecibo(f).paciente.nombre, "");
});

test("cada línea dice qué es, cuánto y por cuánto", () => {
  const [linea] = buildRecibo(facturaBase).items;
  assert.equal(linea.descripcion, "NEURALGAID 300 CAPSULES");
  assert.equal(linea.cantidad, 2);
  assert.equal(linea.total, 305.76);
});

test("el IVU va DESGLOSADO: Estatal + Municipal, y suma el impuesto de la factura", () => {
  const r = buildRecibo(facturaBase);
  assert.deepEqual(r.impuestos.map((i) => i.nombre), ["Estatal", "Municipal"]);
  // Suma en coma flotante: 32.1 + 3.06 no da exactamente 35.16, y el papel imprime a 2 decimales.
  assert.equal(Number(r.impuestos.reduce((s, i) => s + i.monto, 0).toFixed(2)), 35.16);
  assert.equal(r.impuesto, 35.16);
});

test("un impuesto en 0 SÍ se imprime: su ausencia se leería como error de cálculo", () => {
  const f = { ...(facturaBase as object), taxes: [{ name: "Municipal", amount: 0 }] } as never;
  assert.equal(buildRecibo(f).impuestos.length, 1);
});

test("un borrador es un PRESUPUESTO y usa su propio número", () => {
  const f = { ...(facturaBase as object), status: "borrador", displayNumber: null } as never;
  const r = buildRecibo(f, {}, {}, "P-000007");
  assert.equal(r.tipoDocumento, "presupuesto");
  assert.equal(r.numeroDisplay, "P-000007");
});

test("sin número no se imprime «null»: se imprime la raya", () => {
  const f = { ...(facturaBase as object), displayNumber: null } as never;
  assert.equal(buildRecibo(f).numeroDisplay, "—");
});

test("la cantidad EFECTIVA del láser multiplica áreas por días", () => {
  const f = {
    ...(facturaBase as object),
    items: [{ description: "Láser MLS", quantity: 1, unitPrice: 100, discount: 0, total: 2400, meta: { multiplicadores: { dias: 12, areas: 2 } } }],
  } as never;
  const [linea] = buildRecibo(f).items;
  assert.equal(linea.cantidad, 24);
  assert.deepEqual(linea.multiplicadores, { dias: 12, areas: 2 });
});

test("quantityBreakdown (BE #619) pasa de largo, en el item y en sus componentes", () => {
  const qb = { factors: [{ key: "dias", labelKey: "fac.breakdown.sessions", value: 4 }], total: 4, totalLabelKey: "fac.breakdown.therapies" };
  const f = {
    ...(facturaBase as object),
    items: [
      {
        description: "Protocolo rodilla",
        quantity: 1,
        unitPrice: 100,
        discount: 0,
        total: 100,
        quantityBreakdown: null,
        content: [{ name: "Terapia MLS", quantity: 4, quantityBreakdown: qb }],
      },
    ],
  } as never;
  const [linea] = buildRecibo(f).items;
  assert.equal(linea.quantityBreakdown, undefined);
  assert.deepEqual(linea.componentes?.[0].quantityBreakdown, qb);
});

// Owner, 01-dic-2026 (URGENT, cmr-be #788, invoice.kit_prices.view): a facturadora without the
// permission must never see what a kit's own components are worth. The kit's own price (unitPrice/
// total) is untouched either way — only each component's reference price is at stake.
test("un componente sin el permiso invoice.kit_prices.view sale sin precio; el kit y el total no cambian", () => {
  const f = {
    ...(facturaBase as object),
    items: [
      {
        description: "KIT GLP-1",
        quantity: 1,
        unitPrice: 100,
        discount: 0,
        total: 100,
        content: [
          { name: "Semaglutida", quantity: 1, price: 60 },
          { name: "Jeringuillas", quantity: 4, price: 10 },
        ],
      },
    ],
  } as never;
  const conPermiso = buildRecibo(f, {}, {}, null, true).items[0];
  assert.equal(conPermiso.componentes?.[0].precio, 60);
  assert.equal(conPermiso.componentes?.[1].precio, 10);
  assert.equal(conPermiso.total, 100);

  const sinPermiso = buildRecibo(f, {}, {}, null, false).items[0];
  assert.equal(sinPermiso.componentes?.[0].precio, undefined);
  assert.equal(sinPermiso.componentes?.[1].precio, undefined);
  // El nombre y la cantidad de cada componente se siguen viendo; solo el precio desaparece.
  assert.equal(sinPermiso.componentes?.[0].descripcion, "Semaglutida");
  assert.equal(sinPermiso.precioUnitario, 100);
  assert.equal(sinPermiso.total, 100);
});

test("sin pasar el permiso, buildRecibo sigue mostrando los precios (compatibilidad hacia atrás)", () => {
  const f = {
    ...(facturaBase as object),
    items: [{ description: "KIT", quantity: 1, unitPrice: 100, discount: 0, total: 100, content: [{ name: "Componente", quantity: 1, price: 25 }] }],
  } as never;
  assert.equal(buildRecibo(f).items[0].componentes?.[0].precio, 25);
});

// ── El recibo de la DEVOLUCIÓN ────────────────────────────────────────────────────────────────
const devolucionBase = {
  displayNumber: "D-000016",
  date: "2026-09-03",
  status: "activa",
  refundedAmount: 170.46,
  refundedTax: 17.58,
  formaReembolso: "Efectivo",
  empresa: EMPRESA,
  patient: { firstName: "ANA AIXA", lastName: "OTERO ADORNO", displayName: "OTERO ADORNO, ANA AIXA", medicalRecordNumber: "102803" },
  items: [{ invoiceItemId: "li-1", quantity: 1, amount: 170.46, description: "NEURALGAID 300 CAPSULES" }],
} as never;

test("la línea devuelta dice QUÉ se devolvió, con la descripción que manda el backend", () => {
  // Antes decía «1 … 170.46» sin nombrar el producto: el backend no la enviaba y el FE ponía «—».
  const [linea] = buildReciboDevolucion(devolucionBase).items;
  assert.equal(linea.descripcion, "NEURALGAID 300 CAPSULES");
});

test("si el backend no la trae, se usa el mapa de la factura de origen", () => {
  const d = { ...(devolucionBase as object), items: [{ invoiceItemId: "li-1", quantity: 1, amount: 170.46 }] } as never;
  const [linea] = buildReciboDevolucion(d, { "li-1": "NEURALGAID 300 CAPSULES" }).items;
  assert.equal(linea.descripcion, "NEURALGAID 300 CAPSULES");
});

test("el número de la devolución sale formateado del backend, no como entero pelado", () => {
  assert.equal(buildReciboDevolucion(devolucionBase).numeroDisplay, "D-000016");
});

test("la devolución cuadra: subtotal + impuesto = lo devuelto", () => {
  const r = buildReciboDevolucion(devolucionBase);
  assert.equal(r.total, 170.46);
  assert.equal(r.impuesto, 17.58);
  assert.equal(Number((r.subtotal + r.impuesto).toFixed(2)), 170.46);
});

test("el reembolso se muestra como el pago del recibo", () => {
  const r = buildReciboDevolucion(devolucionBase);
  assert.deepEqual(r.pagos.map((p) => [p.formaPagoNombre, p.monto]), [["Efectivo", 170.46]]);
});

test("un reembolso dividido en 2 formas imprime una línea por cada una, no «el primero + el total»", () => {
  // cmr-be-48, refund D-000028/invoice 001232 (Caguas): antes salía «Visa $440.00» (la forma del
  // primer reembolso, con el monto TOTAL) en vez de Visa $320 + Cheque $120.
  const d = {
    ...(devolucionBase as object),
    refundedAmount: 440,
    reimbursements: [
      { paymentMethodName: "Visa", amount: 320 },
      { paymentMethodName: "Cheque", amount: 120 },
    ],
  } as never;
  const r = buildReciboDevolucion(d);
  assert.deepEqual(r.pagos.map((p) => [p.formaPagoNombre, p.monto]), [["Visa", 320], ["Cheque", 120]]);
});

test("reimbursements vacío cae al formaReembolso de siempre, no deja el recibo sin pago", () => {
  const d = { ...(devolucionBase as object), reimbursements: [] } as never;
  const r = buildReciboDevolucion(d);
  assert.deepEqual(r.pagos.map((p) => [p.formaPagoNombre, p.monto]), [["Efectivo", 170.46]]);
});

test("el paciente del recibo de devolución se compone igual que en la factura", () => {
  assert.equal(
    buildReciboDevolucion(devolucionBase).paciente.nombre,
    buildRecibo(facturaBase).paciente.nombre,
  );
});

test("devolución de un paquete de sesiones: quantity 0 no imprime «0 … $300», usa sessions", () => {
  // cmr-be-48, refund D-000028/invoice 001232 (Caguas): el BE manda quantity:0 porque lo devuelto
  // fueron sesiones, no unidades — HILT salió «0 … $300» en vez de «2 x $150».
  const d = {
    ...(devolucionBase as object),
    items: [{ invoiceItemId: "li-2", productId: "p-hilt", quantity: 0, sessions: 2, amount: 300, description: "HILT" }],
  } as never;
  const [linea] = buildReciboDevolucion(d).items;
  assert.equal(linea.cantidad, 2);
  assert.equal(linea.precioUnitario, 150);
  assert.equal(linea.total, 300);
});

// Sales packages (handoff paquetes-de-venta, 14-oct-2026): the REAL line the BE returns.
const LINEA_PAQUETE = {
  description: "LASER INTRAVENOSO - ENDO · Láser IV · 12 terapias",
  quantity: 12,
  unitPrice: 180,
  discount: 720,
  total: 1440,
  salesPackageId: "6d82346f",
  meta: {
    salesPackage: { id: "6d82346f", name: "Láser IV · 12 terapias", sessions: 12, regularUnitPrice: 180, regularPrice: 2160, packagePrice: 1440, savings: 720 },
  },
};

test("a package line carries regular, savings and package price; the foot, «Usted ahorró»", () => {
  const r = buildRecibo({ ...(facturaBase as object), subtotal: 2160, discount: 720, total: 1440, items: [LINEA_PAQUETE] } as never);
  assert.deepEqual(r.items[0].paquete, { nombre: "Láser IV · 12 terapias", precioRegular: 2160, ahorro: 720, ahorroPct: 33, precioPaquete: 1440 });
  assert.equal(r.ahorroPaquetes, 720);
  assert.deepEqual([r.subtotal, r.descuento, r.total], [2160, 720, 1440]);
});

test("an invoice without packages changes nothing: no package, nothing saved", () => {
  const r = buildRecibo(facturaBase as never);
  assert.equal(r.items[0].paquete, undefined);
  assert.equal(r.ahorroPaquetes, 0);
});
