"use client";

import { useTranslations } from "next-intl";

import type { CajaPendingItem } from "@/lib/api/caja";
import { groupPendingByStaff, pendingItemValues } from "@/lib/caja/cuadre-pending";

// Handoff cuadre-pendientes-explicitos (owner, Bayamón 11-dic-2026): dice EXACTAMENTE qué falta para
// cerrar el día — nunca bloquea nada, es solo un aviso ámbar arriba del cuadre.
export function CuadrePendingBanner({ pending }: { pending: CajaPendingItem[] | undefined }) {
  const t = useTranslations("caja.cuadre_total");
  const tPending = useTranslations("caja.pending");
  const tRoot = useTranslations();

  if (!pending || pending.length === 0) return null;

  return (
    <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
      <p className="font-medium">{tPending("closeTitle")}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {groupPendingByStaff(pending).map((item, i) => {
          const divisionLabel = t(item.division === "consulta" ? "divisionConsulta" : "divisionGeneral");
          const values = pendingItemValues(item, divisionLabel);
          // `doesNotBalance` needs the Faltan/Sobran phrase pre-built: ICU `select` branches whose
          // literal text differs per language trip the ICU-placeholder-parity test (it can't tell a
          // select-case literal from a real placeholder), so the translated phrase is built HERE.
          if (values.sign) values.shortfall = tPending(values.sign === "falta" ? "short" : "over", { amount: values.absDifference });
          return (
            <li key={`${item.staffId}-${item.code}-${i}`} className="tabular-nums">
              {tRoot(item.labelKey, values)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
