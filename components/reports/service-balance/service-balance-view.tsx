"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  getAllServiceBalancePatients,
  getServiceBalance,
  getServiceBalancePatients,
  type ServiceBalanceFilters as Filters,
  type ServiceBalancePatient,
  type ServiceBalanceSummary,
} from "@/lib/api/service-balance";
import type { Paginated } from "@/lib/api/types";
import { serviceBalanceCsv } from "@/lib/reports/service-balance";
import { useResource } from "@/hooks/use-resource";
import { useReportClinics } from "@/hooks/use-report-clinics";
import { TabsActions } from "@/components/kit/tabs-actions-slot";
import { StatGrid, Stat, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { ReportActions } from "@/components/reports/report-actions";
import {
  ServiceBalanceFilters,
  type ServiceBalanceFilterState,
} from "@/components/reports/service-balance/service-balance-filters";
import {
  ServiceBalanceDetailTable,
  ServiceBalanceSummaryTable,
  type SummaryPick,
} from "@/components/reports/service-balance/service-balance-tables";

const PAGE_SIZE = 50;
const nint = (v: number) => new Intl.NumberFormat("en-US").format(Number(v ?? 0));
const never = <T,>() => new Promise<T>(() => {});

// «Saldo de servicios» (cmr-be #860, docs/specs/service-balance-report-handoff.md): for any service sold in
// session packages (NPT Stem Cells first), what was bought, applied, is still pending, refunded or moved to
// another clinic, per service × clinic and per purchase. Clinics from the top bar, among those with
// reports.service_balance.read; the BE sums them. Lives as a tab of Facturación general (owner,
// 9-dec-2026: not an Analítica menu item), its print/CSV in the tab bar's actions slot.
export function ServiceBalanceView() {
  const t = useTranslations("serviceBalance");
  const clinics = useReportClinics("reports.service_balance.read");
  const [filters, setFilters] = React.useState<ServiceBalanceFilterState>({ products: [], from: "", to: "", onlyPending: false });
  const [pick, setPick] = React.useState<SummaryPick>(null);
  const [page, setPage] = React.useState(1);
  const printRef = React.useRef<HTMLDivElement>(null);

  const query: Filters = {
    productIds: filters.products.map((p) => p.id),
    from: filters.from || undefined,
    to: filters.to || undefined,
    onlyPending: filters.onlyPending,
  };
  const queryKey = JSON.stringify(query);
  // The detail: the summary filters, narrowed to the picked service × clinic when a summary row is clicked.
  const detailQuery = pick ? { ...query, productIds: [pick.productId], clinicIds: [pick.clinicId] } : query;
  const detailKey = JSON.stringify(detailQuery);

  const summary = useResource<ServiceBalanceSummary>(
    () => (clinics.ready && !clinics.noClinic ? getServiceBalance(query, clinics.choice) : never()),
    [queryKey, clinics.ready, clinics.choiceKey],
  );
  const detail = useResource<Paginated<ServiceBalancePatient>>(
    () => (clinics.ready && !clinics.noClinic ? getServiceBalancePatients(detailQuery, page, PAGE_SIZE, clinics.choice) : never()),
    [detailKey, page, clinics.ready, clinics.choiceKey],
  );
  const data = summary.state.kind === "ok" ? summary.state.data : null;

  function changeFilters(v: ServiceBalanceFilterState) {
    setFilters(v);
    setPick(null);
    setPage(1);
  }
  function changePick(p: SummaryPick) {
    setPick(p);
    setPage(1);
  }

  const pickedRow = pick && data?.rows.find((r) => r.productId === pick.productId && r.clinicId === pick.clinicId);
  const detailTitle = pickedRow
    ? t("detail.titleFor", { service: pickedRow.productName ?? "—", clinic: pickedRow.clinicName ?? "—" })
    : t("detail.title");
  const subtitle = [clinics.coverageText, filters.products.map((p) => p.name).join(", ") || t("filters.allServices")]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-6">
      <TabsActions>
        <ReportActions
          target={printRef}
          title={t("title")}
          subtitle={subtitle}
          fileParts={[t("title"), filters.from, filters.to].filter(Boolean)}
          disabled={!data || data.rows.length === 0}
          csv={async () => serviceBalanceCsv(data, await getAllServiceBalancePatients(detailQuery, clinics.choice), (k) => t(k))}
        />
      </TabsActions>
      <p className="text-sm text-muted-foreground">{t("help")}</p>

      <ServiceBalanceFilters value={filters} onChange={changeFilters} />

      {clinics.noClinic ? (
        <ErrorState message={t("noClinic")} />
      ) : summary.state.kind === "fail" ? (
        <ErrorState message={summary.state.message} />
      ) : !data ? (
        <LoadingPanel rows={4} />
      ) : (
        <div ref={printRef} className="space-y-6">
          <StatGrid variant="cards" cols={6}>
            <Stat label={t("col.patients")} value={nint(data.totals.patientCount)} />
            <Stat label={t("col.purchased")} value={nint(data.totals.purchased)} />
            <Stat label={t("col.applied")} value={nint(data.totals.applied)} />
            <Stat label={t("col.pending")} value={nint(data.totals.pending)} tone="primary" />
            <Stat label={t("col.refunded")} value={nint(data.totals.refunded)} />
            <Stat label={t("col.transferred")} value={nint(data.totals.transferred)} />
          </StatGrid>
          <ServiceBalanceSummaryTable data={data} pick={pick} onPick={changePick} totalLabel={clinics.withScope(t("totals"))} />
          <ServiceBalanceDetailTable
            state={detail.state}
            totals={data.totals}
            onPage={setPage}
            title={detailTitle}
            actions={pick && (
              <button type="button" onClick={() => changePick(null)} className="text-xs font-medium text-primary hover:underline">
                {t("detail.showAll")}
              </button>
            )}
          />
        </div>
      )}
    </div>
  );
}
