"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";

import type { KardexMonitor } from "@/lib/api/inventory-kardex";
import { parseDayUTC } from "@/lib/format/fecha";
import { monitorAllEstimated, monitorText } from "@/lib/inventario/kardex-monitors-config";
import { Panel, RecordTable, Th, Td } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

// cmr-be #939, kardex-monitor-de-infiltraciones-handoff-fe.md: one card per monitor under the daily
// table — what left this product inside another (e.g. infiltrations in Caguas' NANO AER PLUS). A
// monitor at 0 still shows: the owner reconciles the sheet against that number.
export function KardexMonitors({ monitors }: { monitors: readonly KardexMonitor[] }) {
  const t = useTranslations("inventoryKardex.monitor");
  const tRoot = useTranslations();
  const format = useFormatter();
  if (monitors.length === 0) return null;

  // Defensive on purpose: one odd value from the BE must not take the whole kardex screen down.
  const day = (iso: unknown) => {
    const d = parseDayUTC(iso) ?? (typeof iso === "string" ? new Date(iso) : null);
    return d && !Number.isNaN(d.getTime()) ? format.dateTime(d, "dayMonthYear") : (monitorText(iso) ?? "—");
  };
  const qty = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? format.number(n, { maximumFractionDigits: 2 }) : "—");

  return (
    <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
      {monitors.map((m) => {
        const title = monitorText(m.name) ?? (m.labelKey && tRoot.has(m.labelKey) ? tRoot(m.labelKey) : m.slug);
        return (
          <Panel key={m.slug} title={title} description={m.compositeProductIds ? undefined : t("anyComposite")}>
            <div className="space-y-4 p-5">
              <p className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold tabular-nums">{qty(m.quantity)}</span>
                <span className="text-sm text-muted-foreground">{t("inPeriod")}</span>
                {monitorAllEstimated(m.rows) && <Badge variant="outline">{t("estimated")}</Badge>}
              </p>
              {m.byProduct.length > 0 && (
                <ul className="space-y-1 text-sm">
                  {m.byProduct.map((b, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span>{monitorText(b.name) ?? "—"}</span>
                      <span className="tabular-nums">{qty(b.quantity)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {m.rows.length > 0 && (
                <Collapsible>
                  <CollapsibleTrigger className="group inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                    <HugeiconsIcon icon={ArrowDown01Icon} className="size-4 transition-transform group-data-[state=open]:rotate-180" />
                    {t("showRows", { n: m.rows.length })}
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-3 overflow-x-auto">
                    <RecordTable
                      head={
                        <>
                          <Th>{t("col.date")}</Th>
                          <Th>{t("col.patient")}</Th>
                          <Th>{t("col.record")}</Th>
                          <Th>{t("col.product")}</Th>
                          <Th right>{t("col.quantity")}</Th>
                        </>
                      }
                    >
                      {m.rows.map((r, i) => (
                        <tr key={i}>
                          <Td className="tabular-nums">{day(r.date)}</Td>
                          <Td>
                            {r.patientId ? (
                              <Link href={`/patients/${r.patientId}`} className="text-primary hover:underline">
                                {monitorText(r.patient) ?? "—"}
                              </Link>
                            ) : (
                              (monitorText(r.patient) ?? "—")
                            )}
                          </Td>
                          <Td className="font-mono tabular-nums">{monitorText(r.medicalRecordNumber) ?? "—"}</Td>
                          <Td>{monitorText(r.product) ?? "—"}</Td>
                          <Td className="text-right tabular-nums">
                            {r.estimated && <span className="mr-1.5 text-xs text-muted-foreground">{t("estimated")}</span>}
                            {qty(r.quantity)}
                          </Td>
                        </tr>
                      ))}
                    </RecordTable>
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}
