"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import { listCountReports, type CountReportRow } from "@/lib/api/inventory-count-reports";
import { countReportListParams, type CountReportFiltersState } from "@/lib/inventario/count-reports";
import { getMyCentros, type Centro } from "@/lib/api/centers";
import { puedeVerTodosLosCentros } from "@/lib/centros-scope";
import { useResource } from "@/hooks/use-resource";
import { useMe } from "@/hooks/use-me";
import { todayPR } from "@/lib/format/fecha";
import { DataTable, type Column } from "@/components/kit/data-table";
import { StatusBadge } from "@/components/kit/status-badge";
import { CountReportDetail } from "@/components/inventario/count-report-detail";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { Sheet } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TODOS = "__todos__"; // Radix Select no admite value=""

// Inventario › Reportes de cuadre: historial del parseo de los mensajes de las enfermeras
// (correo/WhatsApp) contra el kardex (cmr-be #962). Solo LECTURA + navegación al detalle — la
// ingesta (leer el mensaje con el LLM) la hace el BE sola; esta pantalla nunca la dispara.
export function CountReportsList() {
  const t = useTranslations("inventoryCountReports");
  const tRoot = useTranslations();
  const format = useFormatter();
  const me = useMe();
  const verTodos = puedeVerTodosLosCentros(me.kind === "ok" ? me.me : null);
  const { state: centrosState } = useResource<Centro[]>(() => getMyCentros());
  const centros = centrosState.kind === "ok" ? centrosState.data : [];

  const [filters, setFilters] = React.useState<CountReportFiltersState>({
    from: todayPR(),
    to: todayPR(),
    status: "",
    source: "",
    centerIds: [],
    page: 1,
  });
  const [openId, setOpenId] = React.useState<string | null>(null);

  function onFilter<K extends keyof CountReportFiltersState>(key: K) {
    return (v: CountReportFiltersState[K]) => setFilters((f) => ({ ...f, [key]: v, page: 1 }));
  }

  const params = countReportListParams(filters);
  const key = JSON.stringify(params);
  const { state, reload } = useResource(() => listCountReports(params), [key]);
  const rowsState = React.useMemo(
    () => (state.kind === "ok" ? ({ kind: "ok" as const, data: state.data.items }) : state),
    [state],
  );
  const meta = state.kind === "ok" ? state.data.pagination : { total: 0, page: filters.page, limit: 50 };
  const openRow =
    rowsState.kind === "ok" ? (rowsState.data.find((r) => r.id === openId) ?? null) : null;

  const columns: Column<CountReportRow>[] = [
    {
      key: "clinic",
      header: t("col.clinic"),
      cell: (r) => <span className="text-sm">{r.clinicName}</span>,
    },
    {
      key: "source",
      header: t("col.source"),
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.source === "whatsapp" ? t("source.whatsapp") : t("source.email")}
        </span>
      ),
    },
    {
      key: "sender",
      header: t("col.sender"),
      cell: (r) => <span className="text-xs text-muted-foreground">{r.sender}</span>,
    },
    {
      key: "businessDay",
      header: t("col.businessDay"),
      cell: (r) => <span className="whitespace-nowrap text-xs">{r.businessDay}</span>,
    },
    {
      key: "receivedAt",
      header: t("col.receivedAt"),
      cell: (r) => (
        <span className="whitespace-nowrap text-xs">{format.dateTime(new Date(r.receivedAt), "dateAndTime")}</span>
      ),
    },
    {
      key: "status",
      header: t("col.status"),
      cell: (r) => <StatusBadge kind="countReport" value={r.status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div className="space-y-1">
          <Label className="text-xs">{t("from")}</Label>
          <DatePicker className="h-9" value={filters.from} onChange={onFilter("from")} clearable />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t("to")}</Label>
          <DatePicker className="h-9" value={filters.to} onChange={onFilter("to")} clearable />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t("col.status")}</Label>
          <Select value={filters.status || TODOS} onValueChange={(v) => onFilter("status")(v === TODOS ? "" : v)}>
            <SelectTrigger className="h-9 w-full">
              <SelectValue placeholder={t("allStatuses")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>{t("allStatuses")}</SelectItem>
              <SelectItem value="matched">{tRoot("inventory.countReport.status.matched")}</SelectItem>
              <SelectItem value="differences">{tRoot("inventory.countReport.status.differences")}</SelectItem>
              <SelectItem value="rejected">{tRoot("inventory.countReport.status.rejected")}</SelectItem>
              <SelectItem value="ignored">{tRoot("inventory.countReport.status.ignored")}</SelectItem>
              <SelectItem value="failed">{tRoot("inventory.countReport.status.failed")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t("col.source")}</Label>
          <Select value={filters.source || TODOS} onValueChange={(v) => onFilter("source")(v === TODOS ? "" : v)}>
            <SelectTrigger className="h-9 w-full">
              <SelectValue placeholder={t("allSources")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>{t("allSources")}</SelectItem>
              <SelectItem value="email">{t("source.email")}</SelectItem>
              <SelectItem value="whatsapp">{t("source.whatsapp")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {verTodos && (
          <div className="space-y-1">
            <Label className="text-xs">{t("col.clinic")}</Label>
            <Select
              value={filters.centerIds[0] ?? TODOS}
              onValueChange={(v) => onFilter("centerIds")(v === TODOS ? [] : [v])}
            >
              <SelectTrigger className="h-9 w-full">
                <SelectValue placeholder={t("allCenters")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>{t("allCenters")}</SelectItem>
                {centros.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <DataTable
        columns={columns}
        state={rowsState}
        getRowKey={(r) => r.id}
        onReload={reload}
        onRowClick={(r) => setOpenId(r.id)}
        pagination={{ meta, onPageChange: (page) => setFilters((f) => ({ ...f, page })) }}
        labels={{ empty: t("empty") }}
      />

      <Sheet open={!!openRow} onOpenChange={(o) => !o && setOpenId(null)}>
        {openRow && <CountReportDetail report={openRow} />}
      </Sheet>
    </div>
  );
}
