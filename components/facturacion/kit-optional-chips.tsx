"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { getItemOpcionales, type FacturaItem, type ItemOpcional } from "@/lib/api/facturas";
import { kitOptionalChips } from "@/lib/facturacion/kit-optional-chips";
import { money } from "@/lib/caja/totales";
import { useResource } from "@/hooks/use-resource";
import { AddKitComponentDialog } from "@/components/facturacion/add-kit-component";

// One chip per optional on a kit line, on drafts and issued invoices alike (owner, 9-dec-2026): green
// «✓ Incluye X» for what the line carries, a neutral «Sin X (+$price)» for what it goes without. Leaving
// an optional out is normal, so the neutral chip is information, never a warning, and nothing asks before
// charging or issuing. A click on «Sin X» opens Opcionales on a draft, or «Agregar componente» (with X
// preselected) on an issued invoice when the person may add one.
export function KitOptionalChips({
  invoiceId,
  item,
  centerId,
  issued,
  canAdd,
  disabled,
  onOpenOptionals,
  onDone,
}: {
  invoiceId: string;
  item: FacturaItem;
  centerId?: string;
  issued: boolean;
  /** Issued only: factura.kit_agregar and nothing refunded (the BE refuses it otherwise). */
  canAdd: boolean;
  disabled?: boolean;
  onOpenOptionals: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("facturacion.kit");
  // Refetched when the line's selection changes (Opcionales saved, a component added after issuing).
  const sealed = JSON.stringify(item.optionalItemsIncluded ?? null);
  const res = useResource<ItemOpcional[]>(() => getItemOpcionales(invoiceId, item.id, centerId), [invoiceId, item.id, centerId, sealed]);
  const list = res.state.kind === "ok" ? res.state.data : [];
  const chips = kitOptionalChips(list);
  const [pick, setPick] = React.useState<string | null>(null);

  if (chips.length === 0) return null;
  const clickable = !disabled && (!issued || canAdd);
  const base = "inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums";

  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {chips.map((c) =>
        c.included ? (
          <span key={c.id} className={base + " bg-success text-success-foreground"}>
            {t("optionalIncluded", { name: c.name })}
          </span>
        ) : clickable ? (
          <button
            key={c.id}
            type="button"
            onClick={() => (issued ? setPick(c.id) : onOpenOptionals())}
            title={issued ? t("addComponentIssued") : t("optionalOpen")}
            className={base + " bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"}
          >
            {t("optionalLeftOut", { name: c.name, price: money(c.price) })}
          </button>
        ) : (
          <span key={c.id} className={base + " bg-muted text-muted-foreground"}>
            {t("optionalLeftOut", { name: c.name, price: money(c.price) })}
          </span>
        ),
      )}
      {issued && canAdd && (
        <AddKitComponentDialog
          invoiceId={invoiceId}
          itemId={item.id}
          centerId={centerId}
          options={list.filter((o) => !o.incluido)}
          initialPick={pick ?? ""}
          open={pick != null}
          onOpenChange={(o) => !o && setPick(null)}
          onDone={onDone}
        />
      )}
    </span>
  );
}
