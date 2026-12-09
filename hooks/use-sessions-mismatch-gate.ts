"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { useConfirm } from "@/components/kit/confirm-host";
import { sessionsMismatch } from "@/lib/facturacion/sessions-mismatch";
import { lineMultipliers } from "@/lib/facturacion/line-quantity";
import type { FacturaItem, Producto } from "@/lib/api/facturas";

const n = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

// Aviso amarillo, sin bloquear (handoff aviso-sesiones-distintas-a-cantidad, owner 04-dic-2026 —
// invoice 245957, Bayamón récord 103411, verificado en vivo): antes de emitir, un diálogo lista las
// líneas donde `sessions` no coincide con cantidad × (sessionsPerUnit ?? 1) y ofrece «Corregir» o
// «Emitir así» — nunca bloquea, nunca un toast que se cierra solo. Mismo chequeo en general y en
// consulta; las líneas con multiplicadores (láser áreas×días) ya calculan sus propias sesiones y se
// excluyen vía `sessionsMismatch`.
export function useSessionsMismatchGate(items: FacturaItem[], prodById: Map<string, Producto>): () => Promise<boolean> {
  const t = useTranslations("facturacion");
  const confirm = useConfirm();

  return React.useCallback(async () => {
    const conflicts = items.flatMap((it) => {
      const m = sessionsMismatch({
        quantity: n(it.quantity),
        sessions: it.sessions,
        sessionsPerUnit: prodById.get(String(it.productId))?.sessionsPerUnit ?? null,
        hasMultipliers: !!lineMultipliers(it),
      });
      return m ? [{ it, m }] : [];
    });
    if (conflicts.length === 0) return true;
    const description = conflicts
      .map(({ it, m }) => t("sessionsMismatchDialogLine", { description: it.description ?? "—", qty: n(it.quantity), sessions: m.actual }))
      .join("\n");
    return confirm({
      title: t("sessionsMismatchDialogTitle"),
      description,
      confirmLabel: t("sessionsMismatchIssueAnyway"),
      cancelLabel: t("sessionsMismatchFix"),
      tone: "warning",
    });
  }, [items, prodById, t, confirm]);
}
