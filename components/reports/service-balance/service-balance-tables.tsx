"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import type { ServiceBalancePatient, ServiceBalanceRow, ServiceBalanceSummary } from "@/lib/api/service-balance";
import type { Paginated } from "@/lib/api/types";
import type { ResourceState } from "@/hooks/use-resource";
import { SUMMARY_COUNTS, DETAIL_COUNTS, visibleCounts, type CountKey } from "@/lib/reports/service-balance";
import { parseDayUTC } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState } from "@/components/kit/panel";
import { DataTable, type Column } from "@/components/kit/data-table";

const nint = (v: number) => new Intl.NumberFormat("en-US").format(Number(v ?? 0));

/** A count header with its meaning as a tooltip (serviceBalance.tip.*). */
function CountTh({ k }: { k: CountKey }) {
  const t = useTranslations("serviceBalance");
  return (
    <Th right className={k === "pending" ? "text-primary" : undefined}>
      <span title={t(`tip.${k}`)} className="cursor-help underline decoration-dotted decoration-muted-foreground/50 underline-offset-4">
        {t(`col.${k}`)}
      </span>
    </Th>
  );
}

export type SummaryPick = { productId: string; clinicId: string } | null;

// One row per service × clinic. A click narrows the detail below to that service and clinic (again = all).
export function ServiceBalanceSummaryTable({
  data,
  pick,
  onPick,
  totalLabel,
}: {
  data: ServiceBalanceSummary;
  pick: SummaryPick;
  onPick: (p: SummaryPick) => void;
  totalLabel: string;
}) {
  const t = useTranslations("serviceBalance");
  const counts = visibleCounts(SUMMARY_COUNTS, data.totals);
  const isPicked = (r: ServiceBalanceRow) => pick?.productId === r.productId && pick?.clinicId === r.clinicId;
  return (
    <Panel title={t("summary.title")} description={t("summary.hint")}>
      {data.rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("col.service")}</Th>
              <Th>{t("col.clinic")}</Th>
              <Th right>{t("col.patients")}</Th>
              <Th right>{t("col.purchases")}</Th>
              {counts.map((k) => <CountTh key={k} k={k} />)}
            </>
          }
          foot={
            <tr className="font-semibold">
              <Td colSpan={2}>{totalLabel}</Td>
              <Td className="text-right tabular-nums">{nint(data.totals.patientCount)}</Td>
              <Td className="text-right tabular-nums">{nint(data.totals.purchaseCount)}</Td>
              {counts.map((k) => (
                <Td key={k} className={cn("text-right tabular-nums", k === "pending" && "text-primary")}>{nint(data.totals[k])}</Td>
              ))}
            </tr>
          }
        >
          {data.rows.map((r) => (
            <tr
              key={`${r.productId}|${r.clinicId}`}
              onClick={() => onPick(isPicked(r) ? null : { productId: r.productId, clinicId: r.clinicId })}
              className={cn("cursor-pointer hover:bg-muted/40", isPicked(r) && "bg-primary/5")}
              aria-selected={isPicked(r)}
            >
              <Td>
                <div className="font-medium">{r.productName ?? "—"}</div>
                {r.sku && <div className="text-xs text-muted-foreground tabular-nums">{r.sku}</div>}
              </Td>
              <Td>{r.clinicName ?? "—"}</Td>
              <Td className="text-right tabular-nums">{nint(r.patientCount)}</Td>
              <Td className="text-right tabular-nums">{nint(r.purchaseCount)}</Td>
              {counts.map((k) => (
                <Td key={k} className={cn("text-right tabular-nums", k === "pending" && "font-semibold text-primary")}>{nint(r[k])}</Td>
              ))}
            </tr>
          ))}
        </RecordTable>
      )}
    </Panel>
  );
}

// One row per purchase (patient × service × invoice × clinic), paginated by the BE. The patient always
// shows with name + record + clinic (owner's rule) and links to their record.
export function ServiceBalanceDetailTable({
  state,
  totals,
  onPage,
  title,
  actions,
}: {
  state: ResourceState<Paginated<ServiceBalancePatient>>;
  totals: ServiceBalanceSummary["totals"] | null;
  onPage: (page: number) => void;
  title: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const t = useTranslations("serviceBalance");
  const format = useFormatter();
  const day = (v: string | null) => {
    const d = parseDayUTC(v);
    return d ? format.dateTime(d, "dayMonthYear") : <span className="text-muted-foreground">—</span>;
  };
  const counts = visibleCounts(DETAIL_COUNTS, totals);
  const columns: Column<ServiceBalancePatient>[] = [
    { key: "clinic", header: t("col.clinic"), cell: (p) => p.clinicName ?? "—" },
    { key: "record", header: t("col.record"), cell: (p) => <span className="tabular-nums">{p.recordNumber ?? "—"}</span> },
    {
      key: "patient",
      header: t("col.patient"),
      cell: (p) => (
        <Link href={`/patients/${p.patientId}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
          {p.patientName ?? "—"}
        </Link>
      ),
    },
    {
      key: "service",
      header: t("col.service"),
      cell: (p) => (
        <span>
          {p.productName ?? "—"}
          {p.legacy && <span className="ml-1.5 rounded border px-1 text-[11px] text-muted-foreground">{t("legacy")}</span>}
        </span>
      ),
    },
    { key: "invoice", header: t("col.invoice"), cell: (p) => <span className="tabular-nums">{p.invoiceNumber ?? "—"}</span> },
    { key: "purchaseDate", header: t("col.purchaseDate"), cell: (p) => <span className="tabular-nums">{day(p.purchaseDate)}</span> },
    ...counts.map(
      (k): Column<ServiceBalancePatient> => ({
        key: k,
        header: <span title={t(`tip.${k}`)}>{t(`col.${k}`)}</span>,
        align: "right",
        cell: (p) => <span className={cn("tabular-nums", k === "pending" && p.pending > 0 && "font-semibold text-primary")}>{nint(p[k])}</span>,
      }),
    ),
    { key: "lastApplied", header: <span title={t("tip.lastApplied")}>{t("col.lastApplied")}</span>, cell: (p) => <span className="tabular-nums">{day(p.lastAppliedDate)}</span> },
  ];
  const rowsState: ResourceState<ServiceBalancePatient[]> = state.kind === "ok" ? { kind: "ok", data: state.data.items } : state;
  return (
    <Panel title={title} actions={actions}>
      <DataTable
        columns={columns}
        state={rowsState}
        getRowKey={(p) => `${p.clinicId}|${p.patientId}|${p.productId}|${p.invoiceNumber ?? p.packageIds.join(",")}`}
        labels={{ empty: t("empty") }}
        pagination={state.kind === "ok" ? { meta: state.data.pagination, onPageChange: onPage } : undefined}
      />
    </Panel>
  );
}
