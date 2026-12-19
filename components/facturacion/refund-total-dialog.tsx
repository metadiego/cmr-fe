"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import {
  applyRefundTotal,
  simulateRefundTotal,
  type RefundDetail,
  type RefundTotalResponse,
} from "@/lib/api/refund-detail";
import type { FormaPago } from "@/lib/api/facturas";
import { apiErrorLabel, toastError } from "@/lib/api/errors";
import { missingFields } from "@/lib/forms/missing";
import { parseRefundTotal, refundLineDescription, refundTotalBody, REFUND_TOTAL_REASON_MAX } from "@/lib/facturacion/refund-total";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { RecordTable, Th, Td } from "@/components/kit/panel";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const money = (v: number | null | undefined) => `$${Number(v ?? 0).toFixed(2)}`;

type Sim = { kind: "idle" } | { kind: "busy" } | { kind: "ok"; data: RefundTotalResponse } | { kind: "fail"; message: string };

// «Fijar total» (cmr-be #938, devolucion-desde-el-total-handoff-fe.md): a shortcut over the line
// editor — type the final figure and a reason, see the BE's prorated split (each line before → now,
// reimbursements before → now, warnings), then apply. Never computed here: every number shown is the
// BE's simulation for exactly the body that will be sent.
export function RefundTotalDialog({
  open,
  onOpenChange,
  detail,
  formas,
  invoiceId,
  devId,
  centro,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  detail: RefundDetail;
  formas: readonly FormaPago[];
  invoiceId: string;
  devId: string;
  centro?: string;
  onApplied: () => void;
}) {
  const t = useTranslations("refund.total");
  const tRoot = useTranslations();
  const [form, update] = useDialogForm(() => ({ total: "", reason: "" }), open, detail.id);
  const body = refundTotalBody(form.total, form.reason);
  const bodyKey = body ? `${body.total}|${body.changeReason}` : "";

  // The answer is stored with the body it belongs to: a different (or no) body reads as busy (or
  // idle) without any synchronous setState in the effect.
  const [answer, setAnswer] = React.useState<{ key: string; sim: Sim }>({ key: "", sim: { kind: "idle" } });
  const sim: Sim = !open || !body ? { kind: "idle" } : answer.key === bodyKey ? answer.sim : { kind: "busy" };
  React.useEffect(() => {
    if (!open || !body) return;
    let active = true;
    const key = bodyKey;
    const h = setTimeout(() => {
      simulateRefundTotal(invoiceId, devId, body, centro)
        .then((data) => active && setAnswer({ key, sim: { kind: "ok", data } }))
        .catch((e) => active && setAnswer({ key, sim: { kind: "fail", message: apiErrorLabel(e, tRoot) } }));
    }, 500);
    return () => {
      active = false;
      clearTimeout(h);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bodyKey, invoiceId, devId, centro]);

  const missing = missingFields([
    [t("amount"), form.total.trim().length > 0],
    [t("reason"), form.reason.trim().length > 0],
  ]);
  const invalidTotal = form.total.trim() && parseRefundTotal(form.total) == null ? tRoot("refund.total.invalid") : null;
  const blocks = sim.kind === "ok" ? sim.data.result.simulation.blocks ?? [] : [];
  const reason =
    invalidTotal ??
    (sim.kind === "fail"
      ? sim.message
      : blocks.length > 0
        ? blocks.map((b) => (tRoot.has(b.labelKey ?? "") ? tRoot(b.labelKey!, b.params as Record<string, string | number>) : b.code)).join(" · ")
        : sim.kind === "busy" && body
          ? t("calculating")
          : null);
  const blocked = !!body && (sim.kind !== "ok" || blocks.length > 0);

  const { submitting, submit } = useSubmit(
    async () => {
      if (!body) throw new Error(tRoot("refund.total.invalid"));
      await applyRefundTotal(invoiceId, devId, body, centro);
      toast.success(t("applied"));
    },
    {
      onSuccess: () => {
        onOpenChange(false);
        onApplied();
      },
      onError: (err) => {
        toastError(err, tRoot);
        return true;
      },
    },
  );

  const formaName = (id: string) => formas.find((f) => f.id === id)?.name ?? "—";
  const result = sim.kind === "ok" ? sim.data.result : null;
  const warnings = sim.kind === "ok" ? sim.data.warnings : [];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={t("title")}
      description={t("help", { current: money(detail.refundedAmount) })}
      onSubmit={submit}
      submitLabel={t("apply")}
      submitting={submitting}
      missing={missing}
      reason={reason}
      blocked={blocked}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_1fr]">
        <Field label={t("amount")} htmlFor="refund-total-amount" required error={invalidTotal ?? undefined}>
          <Input
            id="refund-total-amount"
            inputMode="decimal"
            value={form.total}
            onChange={(e) => update({ total: e.target.value })}
            className="tabular-nums"
            autoFocus
          />
        </Field>
        <Field label={t("reason")} htmlFor="refund-total-reason" required>
          <Textarea
            id="refund-total-reason"
            rows={2}
            maxLength={REFUND_TOTAL_REASON_MAX}
            value={form.reason}
            onChange={(e) => update({ reason: e.target.value })}
          />
        </Field>
      </div>

      {!body && <p className="text-sm text-muted-foreground">{t("needBoth")}</p>}

      {result && (
        <div className="space-y-4">
          <RecordTable
            head={
              <>
                <Th>{t("line")}</Th>
                <Th right>{t("quantity")}</Th>
                <Th right>{t("previous")}</Th>
                <Th right>{t("new")}</Th>
                <Th right>{t("tax")}</Th>
              </>
            }
          >
            {result.lines.map((l) => (
              <tr key={`${l.invoiceItemId}|${l.invoiceItemComponentId ?? ""}`}>
                <Td>{refundLineDescription(detail.balances ?? [], l) ?? "—"}</Td>
                <Td className="text-right tabular-nums">{l.quantity}</Td>
                <Td className="text-right tabular-nums text-muted-foreground">{money(l.previousAmount)}</Td>
                <Td className="text-right font-medium tabular-nums">{money(l.amount)}</Td>
                <Td className="text-right tabular-nums">{money(l.taxAmount)}</Td>
              </tr>
            ))}
          </RecordTable>

          {result.reimbursements.length > 0 && (
            <RecordTable
              head={
                <>
                  <Th>{t("reimbursement")}</Th>
                  <Th right>{t("previous")}</Th>
                  <Th right>{t("new")}</Th>
                </>
              }
            >
              {result.reimbursements.map((r) => (
                <tr key={r.paymentMethodId}>
                  <Td>{formaName(r.paymentMethodId)}</Td>
                  <Td className="text-right tabular-nums text-muted-foreground">{money(r.previousAmount)}</Td>
                  <Td className="text-right font-medium tabular-nums">{money(r.amount)}</Td>
                </tr>
              ))}
            </RecordTable>
          )}

          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
            <div className="flex justify-between gap-2 rounded-lg border px-3 py-2">
              <dt className="text-xs font-medium text-muted-foreground">{t("refundedAmount")}</dt>
              <dd className="font-medium tabular-nums">{money(result.refundedAmount)}</dd>
            </div>
            <div className="flex justify-between gap-2 rounded-lg border px-3 py-2">
              <dt className="text-xs font-medium text-muted-foreground">{t("refundedTax")}</dt>
              <dd className="font-medium tabular-nums">{money(result.refundedTax)}</dd>
            </div>
            <div className="flex justify-between gap-2 rounded-lg border px-3 py-2">
              <dt className="text-xs font-medium text-muted-foreground">{t("gap")}</dt>
              <dd className="font-medium tabular-nums">{money(result.simulation.reimbursementGap)}</dd>
            </div>
          </dl>

          {warnings.length > 0 && (
            <div className="space-y-1">
              {warnings.map((w, i) => (
                <p key={i} className="flex items-start gap-1 text-xs text-warning-foreground">
                  <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-3.5 shrink-0" />
                  <span>{tRoot.has(w.labelKey ?? "") ? tRoot(w.labelKey!, w.params as Record<string, string | number>) : w.code}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}
