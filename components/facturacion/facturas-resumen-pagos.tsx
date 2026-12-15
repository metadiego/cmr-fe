"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import type { FacturasResumen } from "@/lib/api/facturas";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// Sticky strip above the invoice list: always-on summary of the WHOLE filtered range (cmr-be #880,
// handoff resumen-de-pagos-en-lista-de-facturas), not just the page on screen. Recalculates on every
// filter change via the same getFacturasResumen() call the old totals bar used. One dense line (owner,
// 11-dic-2026: the 9-card grid read as oversized clutter) instead of a StatGrid of big cards.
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

  const stats: { key: string; label: string; value: string | number; danger?: boolean }[] = [
    { key: "facturas", label: t("resumenPagos.facturas"), value: resumen?.facturas ?? 0 },
    { key: "facturado", label: t("resumenPagos.facturado"), value: money.format(resumen?.importe ?? 0) },
    { key: "cobrado", label: t("resumenPagos.cobrado"), value: money.format(resumen?.pagado ?? 0) },
    {
      key: "pendiente",
      label: t("resumenPagos.pendiente"),
      value: money.format(resumen?.pendiente ?? 0),
      danger: (resumen?.pendiente ?? 0) > 0,
    },
    { key: "pagadas", label: t("resumenPagos.pagadas"), value: resumen?.pagadas ?? 0 },
    { key: "parciales", label: t("resumenPagos.parciales"), value: resumen?.parciales ?? 0 },
    { key: "sinPago", label: t("resumenPagos.sinPago"), value: resumen?.sinPago ?? 0 },
    { key: "exentas", label: esConsulta ? t("totales.cortesias") : t("totales.cienDescuento"), value: resumen?.exentas ?? 0 },
    { key: "anuladas", label: t("resumenPagos.anuladas"), value: resumen?.anuladas ?? 0 },
  ];

  return (
    <div aria-busy={loading || undefined} className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-card px-3 py-2 shadow-xs">
        {totalScopeLabel && <span className="text-xs font-medium text-muted-foreground">{totalScopeLabel}</span>}
        {loading
          ? Array.from({ length: 9 }, (_, i) => <Skeleton key={i} aria-hidden className="h-4 w-14" />)
          : stats.map((s) => (
              <span key={s.key} className="flex items-baseline gap-1 whitespace-nowrap">
                <span className="text-xs text-muted-foreground">{s.label}</span>
                <span className={cn("text-sm font-semibold tabular-nums", s.danger && "text-destructive")}>{s.value}</span>
              </span>
            ))}
      </div>
      {!loading && !!resumen?.porFormaDePago.length && (
        <div className="flex flex-wrap gap-1.5">
          {resumen.porFormaDePago.map((p) => (
            <span
              key={p.formaPagoId}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border bg-card px-2.5 py-0.5 text-xs shadow-xs"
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
