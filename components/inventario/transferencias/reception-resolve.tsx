"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { resolverTransferencia, type TransferenciaItem } from "@/lib/api/transferencias";
import { checkResolve, emptyResolve, released, resolvableItems, resolvePayload, type LineProblem, type ResolveLine } from "@/lib/inventario/transfer-reception";
import { missingFields } from "@/lib/forms/missing";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Panel, RecordTable, Td, Th } from "@/components/kit/panel";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const num = (v: unknown) => Number(v ?? 0) || 0;

// Closing a transfer left «bajo observación» (cmr-be #818): per missing line, what arrived late (moves now),
// what was lost (written off in the ORIGIN, with its reason) and what is released back to the origin's free
// stock. The resolution note is required. Confirms first: it moves and writes off stock.
export function ReceptionResolve({
  transferId,
  tenant,
  items,
  observationNote,
  productName,
  onDone,
}: {
  transferId: string;
  tenant: string;
  items: TransferenciaItem[];
  observationNote: string | null | undefined;
  productName: (it: TransferenciaItem) => string;
  onDone: (message: string) => void;
}) {
  const t = useTranslations("stockReception");
  const tOld = useTranslations("transferencias");
  const confirm = useConfirm();
  const rows = resolvableItems(items);
  const [lines, setLines] = React.useState<Record<string, ResolveLine>>({});
  const [note, setNote] = React.useState("");
  const line = (id: string) => lines[id] ?? emptyResolve();
  const patch = (id: string, p: Partial<ResolveLine>) => setLines((s) => ({ ...s, [id]: { ...(s[id] ?? emptyResolve()), ...p } }));

  const check = checkResolve(rows, lines, note);
  const byId = new Map(rows.map((it) => [it.id, it]));
  const missing = missingFields([
    ...check.reasonMissing.map((id) => [t("lostReasonFor", { product: productName(byId.get(id)!) }), false] as const),
    [t("resolutionNote"), !check.noteMissing],
  ]);
  const problemText = (p: LineProblem) => (p === "negative" ? tOld("err.negativo") : p === "exceeds" ? t("exceedsMissing") : t("notNumber"));
  const hasProblems = Object.keys(check.problems).length > 0;

  const { submitting, submit } = useSubmit(() => resolverTransferencia(transferId, resolvePayload(rows, lines, note), tenant), {
    onSuccess: () => onDone(t("resolved")),
  });
  async function resolve() {
    const ok = await confirm({ title: t("resolveTitle"), description: t("resolveConfirm"), confirmLabel: t("resolve") });
    if (ok) await submit();
  }

  return (
    <Panel title={t("resolveTitle")} description={t("resolveHelp")}>
      {observationNote && (
        <div className="border-b px-5 py-3 text-sm">
          <p className="text-xs font-medium text-muted-foreground">{t("noteLabel")}</p>
          <p>{observationNote}</p>
        </div>
      )}
      <RecordTable
        head={
          <>
            <Th>{tOld("col.producto")}</Th>
            <Th right>{t("missing")}</Th>
            <Th>{t("late")}</Th>
            <Th>{t("lost")}</Th>
            <Th>{t("reason")}</Th>
            <Th right>{t("released")}</Th>
          </>
        }
      >
        {rows.map((it) => {
          const l = line(it.id);
          const problem = check.problems[it.id];
          return (
            <tr key={it.id}>
              <Td className="font-medium">{productName(it)}</Td>
              <Td className="text-right tabular-nums">{num(it.missingQuantity)}</Td>
              <Td>
                <Input inputMode="decimal" aria-label={`${t("late")} · ${productName(it)}`} aria-invalid={!!problem} value={l.late} placeholder="0" onChange={(e) => patch(it.id, { late: e.target.value })} className="h-8 w-24 tabular-nums" />
                {problem && <span className="mt-0.5 block text-xs text-destructive">{problemText(problem)}</span>}
              </Td>
              <Td>
                <Input inputMode="decimal" aria-label={`${t("lost")} · ${productName(it)}`} aria-invalid={!!problem} value={l.lost} placeholder="0" onChange={(e) => patch(it.id, { lost: e.target.value })} className="h-8 w-24 tabular-nums" />
              </Td>
              <Td>
                <Input
                  aria-label={t("lostReasonFor", { product: productName(it) })}
                  aria-invalid={check.reasonMissing.includes(it.id)}
                  value={l.reason}
                  disabled={!(Number(l.lost.replace(",", ".")) > 0)}
                  placeholder={t("reasonPh")}
                  onChange={(e) => patch(it.id, { reason: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                  className="h-8 min-w-40"
                />
              </Td>
              <Td className="text-right tabular-nums text-muted-foreground">{released(it.missingQuantity, l)}</Td>
            </tr>
          );
        })}
      </RecordTable>
      <div className="space-y-4 border-t px-5 py-4">
        <Field label={t("resolutionNote")} htmlFor="resolution-note" required>
          <Textarea id="resolution-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("resolutionPh")} />
        </Field>
        <FormFooter
          primary={{ label: t("resolve"), onClick: () => resolve() }}
          missing={missing}
          reason={hasProblems ? t("fixQuantities") : null}
          blocked={hasProblems}
          submitting={submitting}
        />
      </div>
    </Panel>
  );
}
