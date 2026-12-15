"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { recibirTransferencia, type TransferenciaItem } from "@/lib/api/transferencias";
import { checkReception, fullyReceived, lineMissing, receivePayload, type LineProblem, type ReceiveLine } from "@/lib/inventario/transfer-reception";
import { missingFields } from "@/lib/forms/missing";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Panel, RecordTable, Td, Th } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const num = (v: unknown) => Number(v ?? 0) || 0;

// The destination receives a stock transfer line by line (cmr-be #818; owner 2-dec-2026): received, rejected
// with its reason, and the missing rest computed live. Anything missing asks for the observation note and
// leaves the transfer «bajo observación» (the missing part stays reserved in the origin). Stock moves only
// now, and only what is received. Accepting confirms first; «Rechazar todo» is the parent's reason dialog.
export function ReceptionReceive({
  transferId,
  tenant,
  items,
  productName,
  onDone,
  onRejectAll,
  disabled,
}: {
  transferId: string;
  tenant: string;
  items: TransferenciaItem[];
  productName: (it: TransferenciaItem) => string;
  onDone: (message: string) => void;
  onRejectAll: () => void;
  disabled?: boolean;
}) {
  const t = useTranslations("stockReception");
  const tOld = useTranslations("transferencias");
  const confirm = useConfirm();

  const [lines, setLines] = React.useState<Record<string, ReceiveLine>>({});
  const [note, setNote] = React.useState("");
  const itemsKey = items.map((it) => `${it.id}:${it.quantity}`).join(",");
  const [initFor, setInitFor] = React.useState("");
  if (itemsKey !== initFor) {
    setInitFor(itemsKey);
    setLines(Object.fromEntries(items.map((it) => [it.id, fullyReceived(it.quantity)])));
  }
  const line = (it: TransferenciaItem) => lines[it.id] ?? fullyReceived(it.quantity);
  const patch = (id: string, p: Partial<ReceiveLine>) =>
    setLines((s) => ({ ...s, [id]: { ...(s[id] ?? fullyReceived(0)), ...p } }));

  const check = checkReception(items, lines, note);
  const byId = new Map(items.map((it) => [it.id, it]));
  const missing = missingFields([
    ...check.reasonMissing.map((id) => [t("reasonFor", { product: productName(byId.get(id)!) }), false] as const),
    [t("noteLabel"), !check.noteMissing],
  ]);
  const problemText = (p: LineProblem) =>
    p === "required" ? tOld("err.required") : p === "negative" ? tOld("err.negativo") : p === "exceeds" ? t("exceeds") : t("notNumber");
  const hasProblems = Object.keys(check.problems).length > 0;

  const { submitting, submit } = useSubmit(() => recibirTransferencia(transferId, receivePayload(items, lines, note), tenant), {
    onSuccess: () => onDone(t(`done.${check.outcome}`)),
  });
  async function accept() {
    const ok = await confirm({ title: t("confirmTitle"), description: t(`outcome.${check.outcome}`), confirmLabel: t("accept") });
    if (ok) await submit();
  }

  return (
    <Panel title={t("receiveTitle")} description={t("receiveHelp")}>
      <RecordTable
        head={
          <>
            <Th>{tOld("col.producto")}</Th>
            <Th right>{t("sent")}</Th>
            <Th>{t("received")}</Th>
            <Th>{t("rejected")}</Th>
            <Th>{t("reason")}</Th>
            <Th right>{t("missing")}</Th>
          </>
        }
      >
        {items.map((it) => {
          const l = line(it);
          const problem = check.problems[it.id];
          const short = lineMissing(it.quantity, l);
          const needsReason = check.reasonMissing.includes(it.id);
          return (
            <tr key={it.id}>
              <Td className="font-medium">{productName(it)}</Td>
              <Td className="text-right tabular-nums">{num(it.quantity)}</Td>
              <Td>
                <Input
                  inputMode="decimal"
                  aria-label={`${t("received")} · ${productName(it)}`}
                  aria-invalid={!!problem}
                  value={l.received}
                  onChange={(e) => patch(it.id, { received: e.target.value })}
                  className="h-8 w-24 tabular-nums"
                />
                {problem && <span className="mt-0.5 block text-xs text-destructive">{problemText(problem)}</span>}
              </Td>
              <Td>
                <Input
                  inputMode="decimal"
                  aria-label={`${t("rejected")} · ${productName(it)}`}
                  aria-invalid={!!problem}
                  value={l.rejected}
                  placeholder="0"
                  onChange={(e) => patch(it.id, { rejected: e.target.value })}
                  className="h-8 w-24 tabular-nums"
                />
              </Td>
              <Td>
                <Input
                  aria-label={t("reasonFor", { product: productName(it) })}
                  aria-invalid={needsReason}
                  value={l.reason}
                  disabled={!(Number(l.rejected.replace(",", ".")) > 0)}
                  placeholder={t("reasonPh")}
                  onChange={(e) => patch(it.id, { reason: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                  className="h-8 min-w-40"
                />
              </Td>
              <Td className={"text-right tabular-nums " + (short > 0 ? "font-medium text-warning-foreground" : "text-muted-foreground")}>
                {short}
              </Td>
            </tr>
          );
        })}
      </RecordTable>
      <div className="space-y-4 border-t px-5 py-4">
        {check.shortfall > 0 && (
          <>
            <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning-foreground">{t("shortfallWarn", { n: check.shortfall })}</p>
            <Field label={t("noteLabel")} htmlFor="reception-note" required>
              <Textarea id="reception-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePh")} />
            </Field>
          </>
        )}
        <FormFooter
          primary={{ label: t("accept"), onClick: () => accept() }}
          missing={missing}
          reason={hasProblems ? t("fixQuantities") : null}
          blocked={hasProblems || disabled}
          submitting={submitting}
          extra={
            <Button variant="outline" disabled={submitting || disabled} onClick={onRejectAll}>
              {t("rejectAll")}
            </Button>
          }
        />
      </div>
    </Panel>
  );
}
