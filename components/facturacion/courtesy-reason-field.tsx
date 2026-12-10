"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { listCourtesyReasons, setInvoiceCourtesyReason, type CourtesyReason } from "@/lib/api/courtesies";
import { toastError } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { Field } from "@/components/kit/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// «Motivo de cortesía» (cmr-be #868): shown whenever the invoice has a priced line given away at
// 100% — any state but voided, so an already-issued invoice can be tagged after the fact too, not
// only a draft about to be issued. Saves on every change; no confirm, no approval (owner: "con solo
// saber quién lo hizo es más que suficiente" — created_by/issued_by already carry that).
export function CourtesyReasonField({
  invoiceId,
  value,
  centro,
  disabled,
  onSaved,
}: {
  invoiceId: string;
  value: string | null | undefined;
  centro?: string;
  disabled?: boolean;
  onSaved: () => void;
}) {
  const t = useTranslations("facturacion");
  const tRoot = useTranslations();
  const { state } = useResource<CourtesyReason[]>(() => listCourtesyReasons(false, centro), [centro]);
  const reasons = state.kind === "ok" ? state.data : [];
  const [saving, setSaving] = React.useState(false);

  async function onChange(id: string) {
    setSaving(true);
    try {
      await setInvoiceCourtesyReason(invoiceId, id, centro);
      onSaved();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Field label={t("courtesyReason")} htmlFor="courtesy-reason" hint={t("courtesyReasonHint")}>
      <Select value={value ?? ""} onValueChange={onChange} disabled={disabled || saving}>
        <SelectTrigger id="courtesy-reason" className="w-full"><SelectValue placeholder={t("courtesyReasonPlaceholder")} /></SelectTrigger>
        <SelectContent>
          {reasons.map((r) => (
            <SelectItem key={r.id} value={r.id}>{tRoot.has(r.labelKey) ? tRoot(r.labelKey) : r.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
