"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { getCourtesyReport, type CourtesyReport } from "@/lib/api/courtesies";
import { useResource } from "@/hooks/use-resource";
import { useReportClinics } from "@/hooks/use-report-clinics";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Panel, RecordTable, Th, Td, StatGrid, Stat, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { formatFechaSolo } from "@/lib/format/fecha";

const EMPTY: CourtesyReport = { quantity: 0, total: 0, lines: [], byReason: [], byProduct: [], byPerson: [] };

function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const money = (v: number) => `$${v.toFixed(2)}`;

export default function CourtesyReportPage() {
  const t = useTranslations("courtesyReport");
  const tRoot = useTranslations();
  const tc = useTranslations("common");
  const clinics = useReportClinics("statistics.read");

  const hoy = new Date();
  const primero = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const [desde, setDesde] = React.useState(isoDay(primero));
  const [hasta, setHasta] = React.useState(isoDay(hoy));
  const [query, setQuery] = React.useState({ desde: isoDay(primero), hasta: isoDay(hoy) });

  const res = useResource<CourtesyReport>(
    () => (clinics.ready ? getCourtesyReport(query.desde, query.hasta, clinics.choice) : Promise.resolve(EMPTY)),
    [query.desde, query.hasta, clinics.ready, clinics.choiceKey],
  );
  const data = res.state.kind === "ok" ? res.state.data : null;
  const cargando = res.state.kind === "loading";

  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("help")} />

      {!clinics.ready ? (
        <p className="text-sm text-muted-foreground">{tc("loading")}</p>
      ) : clinics.noClinic ? (
        <p className="text-sm text-muted-foreground">{tRoot("facturacion.general.sinCentro")}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("from")}</span>
              <DatePicker value={desde} onChange={setDesde} className="h-9 w-[160px]" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("to")}</span>
              <DatePicker value={hasta} min={desde} onChange={setHasta} className="h-9 w-[160px]" />
            </label>
            <Button className="h-9" onClick={() => setQuery({ desde, hasta })}>{t("generate")}</Button>
            {clinics.scopeLabel && (
              <div className="ml-auto text-sm text-muted-foreground">{tRoot("reports.clinicScope.covers", { scope: clinics.scopeLabel })}</div>
            )}
          </div>

          {cargando && <LoadingPanel />}
          {res.state.kind === "fail" && <ErrorState message={res.state.message} />}

          {data && !cargando && (
            <>
              <StatGrid cols={3} variant="cards">
                <Stat label={t("totalValue")} value={money(data.total)} />
                <Stat label={t("totalLines")} value={data.quantity} />
                <Stat label={t("totalReasons")} value={data.byReason.length} />
              </StatGrid>

              <div className="grid gap-6 lg:grid-cols-3">
                <Panel title={t("byReason")}>
                  {data.byReason.length === 0 ? (
                    <EmptyState>{t("empty")}</EmptyState>
                  ) : (
                    <RecordTable
                      head={
                        <>
                          <Th>{t("col.reason")}</Th>
                          <Th right>{t("col.quantity")}</Th>
                          <Th right>{t("col.value")}</Th>
                        </>
                      }
                    >
                      {data.byReason.map((r, i) => (
                        <tr key={r.courtesyReasonId ?? `r-${i}`} className={r.courtesyReasonId ? undefined : "text-muted-foreground italic"}>
                          <Td>{r.name ?? tRoot("courtesy_reason.unclassified")}</Td>
                          <Td className="text-right tabular-nums">{r.quantity}</Td>
                          <Td className="text-right tabular-nums">{money(r.value)}</Td>
                        </tr>
                      ))}
                    </RecordTable>
                  )}
                </Panel>

                <Panel title={t("byProduct")}>
                  {data.byProduct.length === 0 ? (
                    <EmptyState>{t("empty")}</EmptyState>
                  ) : (
                    <RecordTable
                      head={
                        <>
                          <Th>{t("col.product")}</Th>
                          <Th right>{t("col.quantity")}</Th>
                          <Th right>{t("col.value")}</Th>
                        </>
                      }
                    >
                      {data.byProduct.map((r, i) => (
                        <tr key={r.productId ?? `p-${i}`}>
                          <Td>{r.description ?? t("none")}</Td>
                          <Td className="text-right tabular-nums">{r.quantity}</Td>
                          <Td className="text-right tabular-nums">{money(r.value)}</Td>
                        </tr>
                      ))}
                    </RecordTable>
                  )}
                </Panel>

                <Panel title={t("byPerson")}>
                  {data.byPerson.length === 0 ? (
                    <EmptyState>{t("empty")}</EmptyState>
                  ) : (
                    <RecordTable
                      head={
                        <>
                          <Th>{t("col.person")}</Th>
                          <Th right>{t("col.quantity")}</Th>
                          <Th right>{t("col.value")}</Th>
                        </>
                      }
                    >
                      {data.byPerson.map((r, i) => (
                        <tr key={r.staffId ?? `s-${i}`}>
                          <Td>{r.name ?? t("none")}</Td>
                          <Td className="text-right tabular-nums">{r.quantity}</Td>
                          <Td className="text-right tabular-nums">{money(r.value)}</Td>
                        </tr>
                      ))}
                    </RecordTable>
                  )}
                </Panel>
              </div>

              <Panel title={t("detail")}>
                {data.lines.length === 0 ? (
                  <EmptyState>{t("empty")}</EmptyState>
                ) : (
                  <RecordTable
                    head={
                      <>
                        <Th>{t("col.invoice")}</Th>
                        <Th>{t("col.date")}</Th>
                        <Th>{t("col.patient")}</Th>
                        <Th>{t("col.product")}</Th>
                        <Th right>{t("col.quantity")}</Th>
                        <Th right>{t("col.value")}</Th>
                        <Th>{t("col.reason")}</Th>
                        <Th>{t("col.note")}</Th>
                        <Th>{t("col.createdBy")}</Th>
                      </>
                    }
                  >
                    {data.lines.map((l) => (
                      <tr key={l.invoiceItemId} className={l.classified ? undefined : "text-muted-foreground italic"}>
                        <Td>{l.number ?? "—"}</Td>
                        <Td>{l.date ? formatFechaSolo(l.date) : "—"}</Td>
                        <Td>{l.patientName ?? "—"}</Td>
                        <Td>{l.description ?? "—"}</Td>
                        <Td className="text-right tabular-nums">{l.quantity}</Td>
                        <Td className="text-right tabular-nums">{money(l.value)}</Td>
                        <Td>{l.classified ? (l.reason ?? "—") : tRoot("courtesy_reason.unclassified")}</Td>
                        <Td>{l.note ?? "—"}</Td>
                        <Td>{l.createdByName ?? "—"}</Td>
                      </tr>
                    ))}
                  </RecordTable>
                )}
              </Panel>
            </>
          )}
        </>
      )}
    </PageContainer>
  );
}
