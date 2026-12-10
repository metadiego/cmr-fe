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
import { Textarea } from "@/components/ui/textarea";

const NOTA_MAX = 500;

// «Motivo de cortesía» (cmr-be #868, ampliación #870): shown whenever the invoice has a priced line
// given away at 100% (or, per the BE's own check at emit, lowered straight to $0 against a catalog
// price > 0) — any state but voided, so an already-issued invoice can be tagged after the fact too,
// not only a draft about to be issued. The reason saves on every change; no confirm, no approval
// (owner: "con solo saber quién lo hizo es más que suficiente" — created_by/issued_by already carry
// that). The note is a SEPARATE, always-optional field (never required, not even with «Otro») that
// saves on blur — the DTO treats each of {motivoCortesiaId, nota} as independently optional, an
// omitted one keeps what the invoice already had.
export function CourtesyReasonField({
  invoiceId,
  value,
  note,
  centro,
  disabled,
  onSaved,
}: {
  invoiceId: string;
  value: string | null | undefined;
  note?: string | null;
  centro?: string;
  disabled?: boolean;
  onSaved: () => void;
}) {
  const t = useTranslations("facturacion");
  const tRoot = useTranslations();
  const { state } = useResource<CourtesyReason[]>(() => listCourtesyReasons(false, centro), [centro]);
  const reasons = state.kind === "ok" ? state.data : [];
  const [saving, setSaving] = React.useState(false);
  const [nota, setNota] = React.useState(note ?? "");
  const [notaDeInvoiceId, setNotaDeInvoiceId] = React.useState(invoiceId);
  if (invoiceId !== notaDeInvoiceId) {
    setNotaDeInvoiceId(invoiceId);
    setNota(note ?? "");
  }

  async function save(payload: { motivoCortesiaId?: string | null; nota?: string | null }) {
    setSaving(true);
    try {
      await setInvoiceCourtesyReason(invoiceId, payload, centro);
      onSaved();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <Field label={t("courtesyReason")} htmlFor="courtesy-reason" hint={t("courtesyReasonHint")}>
        <Select value={value ?? ""} onValueChange={(id) => save({ motivoCortesiaId: id })} disabled={disabled || saving}>
          <SelectTrigger id="courtesy-reason" className="w-full"><SelectValue placeholder={t("courtesyReasonPlaceholder")} /></SelectTrigger>
          <SelectContent>
            {reasons.map((r) => (
              <SelectItem key={r.id} value={r.id}>{tRoot.has(r.labelKey) ? tRoot(r.labelKey) : r.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label={t("courtesyNote")} htmlFor="courtesy-note" hint={t("courtesyNoteHint")}>
        <Textarea
          id="courtesy-note"
          value={nota}
          maxLength={NOTA_MAX}
          disabled={disabled || saving}
          onChange={(e) => setNota(e.target.value)}
          onBlur={() => { const trimmed = nota.trim(); if (trimmed !== (note ?? "")) save({ nota: trimmed }); }}
          rows={2}
        />
      </Field>
    </div>
  );
}
