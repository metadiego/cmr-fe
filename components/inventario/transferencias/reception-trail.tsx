"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { TransferenciaDetalle, TransferenciaItem } from "@/lib/api/transferencias";
import { Panel, RecordTable, Td, Th } from "@/components/kit/panel";

const amount = (v: unknown) => (v == null || v === "" ? null : Number(v));

// What happened to each line of a stock transfer, read-only (cmr-be #818: «dejar rastro de todo»): sent,
// received, rejected, missing, arrived late, lost and their reasons, plus when it was received, the
// observation note and its resolution. A value the BE has not written is a muted dash, never a guess.
export function ReceptionTrail({
  detail,
  productName,
}: {
  detail: TransferenciaDetalle;
  productName: (it: TransferenciaItem) => string;
}) {
  const t = useTranslations("stockReception");
  const tOld = useTranslations("transferencias");
  const format = useFormatter();
  const tr = detail.transfer;
  const cell = (v: unknown) => {
    const n = amount(v);
    return n == null ? <span className="text-muted-foreground">—</span> : n;
  };
  const when = (iso: string | null | undefined) => (iso ? format.dateTime(new Date(iso), "dateAndTime") : null);
  const facts = [
    [t("receivedAt"), when(tr.receivedAt)],
    [t("noteLabel"), tr.observationNote],
    [t("resolvedAt"), when(tr.observationResolvedAt)],
    [t("resolutionNote"), tr.observationResolutionNote],
  ].filter(([, v]) => !!v) as [string, string][];
  return (
    <Panel title={t("trailTitle")}>
      {facts.length > 0 && (
        <dl className="grid gap-3 border-b px-5 py-3 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
              <dd className="text-sm tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <RecordTable
        head={
          <>
            <Th>{tOld("col.producto")}</Th>
            <Th right>{t("sent")}</Th>
            <Th right>{t("received")}</Th>
            <Th right>{t("rejected")}</Th>
            <Th right>{t("missing")}</Th>
            <Th right>{t("late")}</Th>
            <Th right>{t("lost")}</Th>
            <Th>{t("reason")}</Th>
          </>
        }
      >
        {detail.items.map((it) => {
          const reasons = [it.lineReason, it.resolutionReason].filter(Boolean).join(" · ");
          return (
            <tr key={it.id}>
              <Td className="font-medium">{productName(it)}</Td>
              <Td className="text-right tabular-nums">{cell(it.quantity)}</Td>
              <Td className="text-right tabular-nums">{cell(it.receivedQuantity)}</Td>
              <Td className="text-right tabular-nums">{cell(it.rejectedQuantity)}</Td>
              <Td className="text-right tabular-nums">{cell(it.missingQuantity)}</Td>
              <Td className="text-right tabular-nums">{cell(it.lateReceivedQuantity)}</Td>
              <Td className="text-right tabular-nums">{cell(it.lostQuantity)}</Td>
              <Td className="text-muted-foreground">{reasons || "—"}</Td>
            </tr>
          );
        })}
      </RecordTable>
    </Panel>
  );
}
