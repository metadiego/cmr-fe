"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { actualizarItem, type FacturaItem } from "@/lib/api/facturas";
import { type Impuesto } from "@/lib/api/precios";
import { useSubmit } from "@/components/kit/use-submit";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";

// Corregir el IMPUESTO de una línea, incluso en una factura EMITIDA (caso real: salió con el impuesto
// equivocado). PUT /facturas/:id/items/:itemId {impuestoId} recomputa los totales y puede dejar saldo
// (se cobra la diferencia normal). Solo lista impuestos APLICABLES (parentId null); el desglose
// Estatal/Municipal lo calcula el servidor. Gate factura.reparar (ya resuelto por quien abre el botón).
// Handoff HANDOFF-ivu-compuesto-y-corregir-impuesto-de-linea.
export function CorregirImpuestoDialog({
  open,
  onOpenChange,
  facturaId,
  item,
  impuestos,
  centro,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  facturaId: string;
  item: FacturaItem;
  impuestos: Impuesto[];
  centro?: string;
  onSaved: () => void;
}) {
  const t = useTranslations("facturacion");
  const SIN = "__sin_impuesto__";
  // Always has a value ("no tax" is a choice), so nothing can be missing.
  const [sel, setSel] = React.useState<string>(item.taxId ? String(item.taxId) : SIN);
  const { submitting, submit } = useSubmit(
    () => actualizarItem(facturaId, item.id, { taxId: sel === SIN ? null : sel } as never, centro),
    { onSuccess: () => onSaved() },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={t("corregirImpuesto.titulo", { nombre: item.description ?? "" })}
      onSubmit={() => submit()}
      submitting={submitting}
    >
      <Field label={t("corregirImpuesto.impuesto")} htmlFor="line-tax">
        <Select value={sel} onValueChange={setSel}>
          <SelectTrigger id="line-tax"><SelectValue /></SelectTrigger>
          <SelectContent>
            {/* "Sin impuesto" (exento) + solo los APLICABLES (parentId null): nunca sus componentes. */}
            <SelectItem value={SIN}>{t("corregirImpuesto.sinImpuesto")}</SelectItem>
            {impuestos.map((im) => {
              // El nombre del catálogo a veces YA trae la tasa ("IVU PR (11.5%)"): no duplicarla.
              const base = im.name || im.slug;
              const label = im.rate != null && !/%/.test(base) ? `${base} (${im.rate}%)` : base;
              return <SelectItem key={im.id} value={im.id}>{label}</SelectItem>;
            })}
          </SelectContent>
        </Select>
      </Field>
      <Alert variant="warning" className="text-xs">
        <AlertDescription>{t("corregirImpuesto.aviso")}</AlertDescription>
      </Alert>
    </FormDialog>
  );
}
