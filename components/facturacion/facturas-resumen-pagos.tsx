"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import type { FacturasResumen } from "@/lib/api/facturas";
import { Stat, StatGrid } from "@/components/kit/panel";
import { Skeleton } from "@/components/ui/skeleton";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// Sticky strip above the invoice list: always-on summary of the WHOLE filtered range (cmr-be #880,
// handoff resumen-de-pagos-en-lista-de-facturas), not just the page on screen. Recalculates on every
// filter change via the same getFacturasResumen() call the old totals bar used.
export function FacturasResumenPagos({
  resumen,
  loading,
  esConsulta,
  totalScopeLabel,
  borradores,
}: {
  resumen: FacturasResumen | null;
  loading: boolean;
  esConsulta: boolean;
  /** Which clinic(s) the range covers, for multi-clinic "Ambos" views; null on a single-clinic screen. */
  totalScopeLabel: string | null;
  /** Drafts don't count as a sale and the BE resumen excludes them on purpose: shown as a small aside. */
  borradores: number;
}) {
  const t = useTranslations("facturacionList");

  const value = (n: number | undefined) =>
    loading ? <Skeleton aria-hidden className="my-1 h-7 w-12" /> : <span className="tabular-nums">{n ?? 0}</span>;
  const moneyValue = (n: number | undefined) =>
    loading ? <Skeleton aria-hidden className="my-1 h-7 w-16" /> : <span className="tabular-nums">{money.format(n ?? 0)}</span>;

  return (
    <div aria-busy={loading || undefined} className="space-y-3">
      {totalScopeLabel && <p className="text-xs font-medium text-muted-foreground">{totalScopeLabel}</p>}
      <StatGrid variant="cards" cols={5}>
        <Stat label={t("resumenPagos.facturas")} value={value(resumen?.facturas)} />
        <Stat label={t("resumenPagos.facturado")} value={moneyValue(resumen?.importe)} />
        <Stat label={t("resumenPagos.cobrado")} value={moneyValue(resumen?.pagado)} />
        <Stat
          label={t("resumenPagos.pendiente")}
          value={moneyValue(resumen?.pendiente)}
          tone={!loading && (resumen?.pendiente ?? 0) > 0 ? "danger" : undefined}
        />
        <Stat label={t("resumenPagos.pagadas")} value={value(resumen?.pagadas)} />
        <Stat label={t("resumenPagos.parciales")} value={value(resumen?.parciales)} />
        <Stat label={t("resumenPagos.sinPago")} value={value(resumen?.sinPago)} />
        <Stat label={esConsulta ? t("totales.cortesias") : t("totales.cienDescuento")} value={value(resumen?.exentas)} />
        <Stat label={t("resumenPagos.anuladas")} value={value(resumen?.anuladas)} />
      </StatGrid>
      {!loading && !!resumen?.porFormaDePago.length && (
        <div className="flex flex-wrap gap-2">
          {resumen.porFormaDePago.map((p) => (
            <span
              key={p.formaPagoId}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs shadow-xs"
            >
              <span className="font-medium">{p.nombre}</span>
              <span className="tabular-nums text-muted-foreground">{money.format(p.monto)}</span>
              <span className="text-muted-foreground">
                {t("resumenPagos.paymentsIn", { pagos: p.pagos, facturas: p.facturas })}
              </span>
            </span>
          ))}
        </div>
      )}
      {!loading && borradores > 0 && (
        <p className="text-xs text-muted-foreground">{t("totales.borradores", { n: borradores })}</p>
      )}
    </div>
  );
}
