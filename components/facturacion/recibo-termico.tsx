"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import type { Recibo } from "@/lib/factura/build-recibo";
import { formaPagoLabel } from "@/lib/facturacion/forma-pago-label";
import {
  hasMultipliers,
  multipliersText,
  quantityBreakdownText,
  receiptDateParts,
  receiptFooter,
  receiptMoney as money,
  receiptTitleKey,
  type QuantityBreakdown,
} from "@/lib/factura/receipt-format";
import { formatPhone } from "@/lib/patients/phone-list";

function Dashed() {
  return <div className="my-1 border-t border-dashed border-black" />;
}

function Line({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div className={"flex justify-between gap-2 " + (bold ? "font-bold" : "")}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

// Presentational thermal receipt. Pure: receives a Recibo, renders paper. Its ESC/POS twin for the
// print hub is lib/print/receipt-escpos.ts — same blocks, same order: change both together.
// On screen it shows as a paper preview; print CSS (globals.css, `.recibo-print`)
// isolates it and sizes @page to the IMPRINTABLE width (`--recibo-ancho`, default 72mm — el ancho
// imprimible del rollo, NO 80mm que es el del papel). No fijamos un ancho en px/mm aquí: un solo
// ancho manda (la variable), en pantalla y en papel. Degrades gracefully with partial data.
export function ReciboTermico({ recibo }: { recibo: Recibo }) {
  const t = useTranslations("receipt");
  const tRoot = useTranslations();
  const { fecha, hora } = receiptDateParts(recibo.fecha);
  // Label de un multiplicador (fac.col.<clave>), data-driven; fallback a la clave.
  const multLabel = (k: string) => (tRoot.has(`fac.col.${k}`) ? tRoot(`fac.col.${k}`) : k);
  const multTexto = (m: Record<string, number>) => multipliersText(m, multLabel);
  // Leyenda de una línea/componente: si el BE manda quantityBreakdown (grupo en modo "breakdown",
  // cmr-be #619) esa sustituye a la de multiplicadores — nunca las dos juntas. labelKey ya viene
  // completo (fac.breakdown.sessions, fac.col.areas…), así que se resuelve con tRoot directo.
  const legend = (it: { multiplicadores?: Record<string, number>; quantityBreakdown?: QuantityBreakdown | null }) =>
    it.quantityBreakdown
      ? quantityBreakdownText(it.quantityBreakdown, tRoot)
      : hasMultipliers(it)
        ? multTexto(it.multiplicadores!)
        : null;
  // Terapias con multiplicadores o breakdown → leyenda al pie (una por línea).
  const conMultiplicadores = recibo.items.filter((it) => hasMultipliers(it) || !!it.quantityBreakdown);
  const emp = recibo.empresa;

  return (
    <div className="recibo-print mx-auto bg-white px-3 py-4 font-mono text-[8.25pt] leading-tight text-black">
      {/* Sin ancho impuesto aquí: en PANTALLA el ancho lo pone @media screen (--recibo-ancho); en
          IMPRESIÓN es width:auto → se ajusta al papel del driver (Chrome/Firefox, cualquier rollo).
          Fuente en pt (unidad del papel), no px, para que no dependa del ancho de pantalla. */}
      {/* Aire ARRIBA: unos milímetros de avance para que el encabezado no arranque pegado al borde/corte previo. */}
      <div aria-hidden style={{ height: "6mm" }} />
      {recibo.anulada && (
        <div className="mb-1 border border-black py-0.5 text-center text-[12pt] font-bold tracking-widest">
          {t("void")}
        </div>
      )}

      {/* Encabezado: logo + empresa/sucursal (o nombre del centro si el bloque
          fiscal aún no llega del BE). */}
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={recibo.logoUrl ?? "/img/logo_cmr.png"}
          alt=""
          className="mx-auto mb-1 max-h-[18mm] w-auto object-contain"
        />
        <div className="text-[9.75pt] font-bold uppercase">{emp?.legalName ?? ""}</div>
        {emp?.tradeName && <div>{emp.tradeName}</div>}
        {emp?.sucursal && <div>{emp.sucursal}</div>}
        {emp?.address && (
          <div className="whitespace-pre-line">{emp.address}</div>
        )}
        {emp?.phone && <div>{formatPhone(emp.phone)}</div>}
        {emp?.email && <div>{emp.email}</div>}
        {emp?.taxRegistration && (
          <div>
            {emp.taxRegistrationLabel ? `${emp.taxRegistrationLabel}: ` : ""}
            {emp.taxRegistration}
          </div>
        )}
      </div>

      <Dashed />

      <div className="flex justify-between font-bold">
        <span>
          {/* Presupuesto (borrador no emitido), devolución o factura. Handoff imprimir-presupuesto. */}
          {t(receiptTitleKey(recibo))}{" "}
          #{recibo.numeroDisplay}
        </span>
        <span className="font-normal">{fecha}</span>
      </div>
      {recibo.facturaOrigen && <div>{t("originInvoice", { number: recibo.facturaOrigen })}</div>}

      <Dashed />

      {/* Paciente — rótulo bilingüe por requisito legal (igual que el legacy). */}
      <div className="font-semibold">{t("patientLabelEn")}</div>
      <div className="mb-0.5">{t("patientLabelEs")}</div>
      <div className="font-bold uppercase">{recibo.paciente.nombre || "—"}</div>
      {recibo.paciente.record && (
        <div>
          {t("record")} # {recibo.paciente.record}
        </div>
      )}
      {recibo.paciente.docId && <div>ID {recibo.paciente.docId}</div>}

      <Dashed />

      {/* Líneas */}
      {recibo.items.map((it, i) => (
        <div key={i} className="mb-1">
          <div className="uppercase">{it.descripcion}</div>
          <div className="flex justify-between gap-2">
            <span>
              {it.cantidad}
              {legend(it) ? ` (${legend(it)})` : ""}
              {" "}x {money(it.precioUnitario)}
              {it.descuento > 0 ? ` − ${money(it.descuento)}` : ""}
            </span>
            <span className="shrink-0 tabular-nums">{money(it.total)}</span>
          </div>
          {/* Sales package evidence: regular price, savings and what is paid (meta.salesPackage). */}
          {it.paquete && (
            <div className="pl-3 text-[0.85em]">
              <div className="font-medium">{t("packageLine", { name: it.paquete.nombre })}</div>
              <div className="flex justify-between gap-2"><span>{t("regularPrice")}</span><span className="tabular-nums">{money(it.paquete.precioRegular)}</span></div>
              <div className="flex justify-between gap-2"><span>{t("savings")} ({it.paquete.ahorroPct}%)</span><span className="tabular-nums">− {money(it.paquete.ahorro)}</span></div>
              <div className="flex justify-between gap-2 font-medium"><span>{t("packagePrice")}</span><span className="tabular-nums">{money(it.paquete.precioPaquete)}</span></div>
            </div>
          )}
          {/* "Incluye:" del kit (item.contenido); en compacto no viene. Indentado + fuente menor.
              El precio es de REFERENCIA (no suma al total). */}
          {it.componentes && it.componentes.length > 0 && (
            <div className="mt-0.5 pl-3 text-[0.85em] opacity-80">
              <div className="font-medium">
                {t("includes")}:
                {it.protocoloVisitas ? <span className="ml-1 font-normal">{t("protocolVisits", { n: it.protocoloVisitas })}</span> : null}
              </div>
              {it.componentes.map((c, j) => (
                <div key={j}>
                  <div className="flex justify-between gap-2">
                    {/* El número suelto se sustituye por el desglose cuando el grupo del componente
                        está en modo "breakdown" (cmr-be #619) — "4 Sesiones × 1 Área = 4 Terapias". */}
                    <span>{c.quantityBreakdown ? quantityBreakdownText(c.quantityBreakdown, tRoot) : c.cantidad} · {c.descripcion}</span>
                    {c.precio != null && <span className="shrink-0 tabular-nums">{money(c.precio)}</span>}
                  </div>
                  {!c.quantityBreakdown && c.multiplicadores && Object.keys(c.multiplicadores).length > 0 && (
                    <div className="pl-3 text-[0.9em] italic opacity-80">({multTexto(c.multiplicadores)})</div>
                  )}
                  {c.nota && <div className="pl-3 text-[0.9em] italic opacity-80">{c.nota}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      <Dashed />

      {/* Totales */}
      <Line label={t("subtotal")} value={money(recibo.subtotal)} />
      {recibo.descuento > 0 && (
        <Line label={t("discount")} value={`− ${money(recibo.descuento)}`} />
      )}
      {recibo.impuestos.length > 0
        ? recibo.impuestos.map((im, i) => (
            <Line
              key={i}
              label={(im.nombre || t("tax")) + (im.tasa != null ? ` (${im.tasa}%)` : "")}
              value={money(im.monto)}
            />
          ))
        : recibo.impuesto > 0 && (
            <Line label={t("tax")} value={money(recibo.impuesto)} />
          )}
      {recibo.envio > 0 && <Line label={t("shipping")} value={money(recibo.envio)} />}
      <div className="mt-0.5 border-t border-black pt-0.5">
        <Line label={t("total")} value={money(recibo.total)} bold />
      </div>
      {(recibo.ahorroPaquetes ?? 0) > 0 && (
        <Line label={t("youSaved")} value={money(recibo.ahorroPaquetes ?? 0)} bold />
      )}
      {recibo.montoAbonado > 0 && (
        <Line label={t("paid")} value={money(recibo.montoAbonado)} />
      )}
      {(recibo.reembolsado ?? 0) !== 0 && <Line label={t("refunded")} value={money(recibo.reembolsado ?? 0)} />}
      {recibo.saldo > 0 && (
        <Line label={t("balance")} value={money(recibo.saldo)} bold />
      )}

      {/* Pagos (pendiente BE: pagos[]) */}
      {recibo.pagos.length > 0 && (
        <>
          <Dashed />
          {recibo.pagos.map((p, i) => (
            <Line
              key={i}
              label={(p.reembolso ? `${t("refund")} ` : "") + formaPagoLabel(tRoot, p.clave, p.formaPagoNombre) + (p.referencia ? ` ${p.referencia}` : "")}
              value={money(p.monto)}
            />
          ))}
        </>
      )}

      {recibo.atendidoPor && (
        <>
          <Dashed />
          <div>
            {t("attendedBy")}: {recibo.atendidoPor}
          </div>
        </>
      )}

      {/* Leyenda de terapias con multiplicadores o breakdown (láser: días × áreas) — una por terapia */}
      {conMultiplicadores.length > 0 && (
        <>
          <Dashed />
          <div className="space-y-0.5 text-[7.5pt]">
            {conMultiplicadores.map((it, i) => (
              <div key={i}>* {it.descripcion} — {legend(it)}</div>
            ))}
          </div>
        </>
      )}

      {/* Pie — depende del ESTADO: borrador = presupuesto (piePresupuesto); emitida/pagada/… = pieFactura.
          Todo sale de `empresa` (multilínea); nada hardcodeado, sin URLs viejas. */}
      <Dashed />
      <div className="text-center">
        <div>{t("thanks")}</div>
        {(() => {
          const pie = receiptFooter(recibo);
          return pie ? <div className="mt-0.5 whitespace-pre-line">{pie}</div> : null;
        })()}
        {emp?.website && <div className="mt-0.5">{emp.website}</div>}
        {hora && (
          <div className="mt-0.5">
            {fecha} {hora}
          </div>
        )}
      </div>

      {/* Página EN BLANCO forzada al final: `break-before:page` obliga un salto de página real (no solo
          espacio dentro de la misma), así el corte cae en esa página vacía y nunca en el texto de la
          factura, sea cual sea la distancia fija del cortador. Lleva líneas con contenido (no solo altura
          en CSS) por si algún driver recorta el blanco puro sin tinta antes de imprimir. */}
      <div aria-hidden style={{ breakBefore: "page", pageBreakBefore: "always" }}>
        {Array.from({ length: 10 }, (_, i) => <div key={i}>&nbsp;</div>)}
      </div>
    </div>
  );
}
