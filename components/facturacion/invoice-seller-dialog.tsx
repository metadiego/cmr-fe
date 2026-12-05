"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { editarCabeceraFactura, type EditarCabeceraPayload, type FacturaConItems } from "@/lib/api/facturas";
import { listMoneyPickerStaff } from "@/lib/api/personal";
import { currentStaffId, reassignOptions, staffName } from "@/lib/facturacion/reassign-user-missing";
import { invoiceUserMissing } from "@/lib/facturacion/invoice-user-missing";
import { useResource } from "@/hooks/use-resource";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { ControlSkeleton } from "@/components/kit/skeletons";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";

// Invoice seller → PUT /invoices/:id/header { userId: STAFF id } (cmr-be #749), from the center's staff who may
// sell (lib/pickers/money-pickers.ts `seller`), like «Cambiar usuario». Spec vendedor-de-la-factura-desde-el-personal.md.
export function InvoiceSellerDialog({ open, onOpenChange, centro, factura, onSaved }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  centro?: string;
  factura: FacturaConItems;
  onSaved: () => void;
}) {
  const t = useTranslations("facturacion");
  const home = (factura as { clinicId?: string }).clinicId ?? centro; // the staff must serve the INVOICE's center (#749)
  const staffRes = useResource(() => (open ? listMoneyPickerStaff("seller", home) : Promise.resolve([])), [open, home]);
  const person = (String(factura.status ?? "") === "borrador" ? factura.createdBy : factura.issuedBy) ?? factura.emisor;
  const staff = staffRes.state.kind === "ok" ? staffRes.state.data : [];
  // The current seller, matched to a listed staff row; one without the seller functions (a historical sale)
  // is still shown by the picker's `current`, under the id and name the invoice carries.
  const seller = person && !person.esLlave ? person : null;
  const actual = currentStaffId(staff, seller) ?? seller?.id ?? null;
  const options = reassignOptions(staff, actual);
  const [picked, setSel] = React.useState<string>(""), sel = picked || actual || "";
  const missing = invoiceUserMissing({ userId: sel }).map(() => t("usuarioResponsable"));
  const { submitting, submit } = useSubmit(
    () => editarCabeceraFactura(String(factura.id), { userId: sel } as EditarCabeceraPayload, centro),
    { onSuccess: () => onSaved() },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={t("corregirUsuarioTitle")}
      onSubmit={() => submit()}
      submitting={submitting}
      missing={missing}
    >
      <Field label={t("usuarioResponsable")} htmlFor="invoice-user" required>
        {staffRes.state.kind === "loading" ? <ControlSkeleton /> : (
        <Select value={sel} onValueChange={setSel}>
          <SelectTrigger id="invoice-user"><SelectValue placeholder={t("elegirUsuario")} /></SelectTrigger>
          <SelectContent>
            <StaffSelectItems
              items={options}
              value={(p) => p.id}
              label={(p) => staffName(p)}
              current={{ value: actual, label: seller?.name || actual }}
            />
          </SelectContent>
        </Select>
        )}
      </Field>
      <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{t("corregirUsuarioAyuda")}</p>
    </FormDialog>
  );
}
