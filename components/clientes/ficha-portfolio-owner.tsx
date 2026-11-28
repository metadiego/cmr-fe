"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import { getPatientPortfolio, type PortfolioHistoryRow } from "@/lib/api/patient-portfolio";
import { reasonKey } from "@/lib/pacientes/portfolio-owner";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { ErrorState, Panel } from "@/components/kit/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PortfolioOwnerDialog } from "@/components/clientes/portfolio-owner-dialog";

/** How many history rows show before «Ver todo». */
const FIRST_ROWS = 3;

// «Dueño» on the patient record: who owns the patient now and every change, newest first (cmr-be #744,
// spec docs/specs/patient-portfolio-owner.md). «Cambiar» only for patients.portfolio.transfer.
export function FichaPortfolioOwner({ patientId, centerId }: { patientId: string; centerId?: string }) {
  const t = useTranslations("patients.portfolio");
  const { can } = useCan();
  const res = useResource(() => getPatientPortfolio(patientId, centerId), [patientId, centerId]);
  const [open, setOpen] = React.useState(false);
  const [all, setAll] = React.useState(false);

  const data = res.state.kind === "ok" ? res.state.data : null;
  const canChange = can("patients.portfolio.transfer") && !!data;

  return (
    <Panel
      title={t("title")}
      actions={
        canChange ? (
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            {t("change")}
          </Button>
        ) : undefined
      }
    >
      {res.state.kind === "loading" && (
        <div className="space-y-3 px-5 py-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      )}
      {res.state.kind === "fail" && (
        <div className="px-5 py-4">
          <ErrorState message={t("loadFailed")} />
        </div>
      )}
      {data && (
        <>
          <div className="border-b px-5 py-3.5">
            <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("currentOwner")}</dt>
            <dd className={data.ownerName ? "mt-1 text-sm" : "mt-1 text-sm text-muted-foreground"}>
              {data.ownerName ?? t("noOwner")}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("history")}</p>
            {data.history.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">{t("noHistory")}</p>
            ) : (
              <ol className="mt-2 space-y-3">
                {(all ? data.history : data.history.slice(0, FIRST_ROWS)).map((h) => (
                  <HistoryItem key={h.id} row={h} />
                ))}
              </ol>
            )}
            {data.history.length > FIRST_ROWS && (
              <Button variant="link" size="sm" className="mt-2 h-auto px-0" onClick={() => setAll(!all)}>
                {all ? t("showLess") : t("showAll", { count: data.history.length })}
              </Button>
            )}
          </div>
        </>
      )}
      {canChange && data && (
        <PortfolioOwnerDialog
          open={open}
          onOpenChange={setOpen}
          patientId={patientId}
          centerId={centerId}
          current={{ id: data.ownerId, name: data.ownerName }}
          onDone={res.reload}
        />
      )}
    </Panel>
  );
}

function HistoryItem({ row }: { row: PortfolioHistoryRow }) {
  const t = useTranslations("patients");
  const format = useFormatter();
  const nobody = t("portfolio.noOwner");
  return (
    <li className="text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-medium">{t(reasonKey(row.reason))}</span>
        <time className="text-xs text-muted-foreground tabular-nums" dateTime={row.createdAt}>
          {format.dateTime(new Date(row.createdAt), "dateAndTime")}
        </time>
      </div>
      <p className="text-muted-foreground">
        {t("portfolio.fromTo", {
          from: row.previousOwnerName ?? (row.previousOwnerId ? t("portfolio.unknownStaff") : nobody),
          to: row.newOwnerName ?? (row.newOwnerId ? t("portfolio.unknownStaff") : nobody),
        })}
        {row.actorName ? ` · ${t("portfolio.by", { name: row.actorName })}` : ""}
      </p>
      {row.note && <p className="mt-0.5 text-xs text-muted-foreground italic">{row.note}</p>}
    </li>
  );
}
