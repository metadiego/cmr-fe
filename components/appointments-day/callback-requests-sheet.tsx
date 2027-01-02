"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";

import {
  listCallbackRequests,
  type CallbackRequest,
  type CallbackRequestCategory,
  type CallbackRequestFilter,
} from "@/lib/api/callback-requests";
import type { Centro } from "@/lib/api/centers";
import { apiErrorLabel } from "@/lib/api/errors";
import { groupCallbackRequests } from "@/lib/comunicaciones/callback-requests";
import { listSmsMessages } from "@/lib/api/callcenter-sms";
import { inDaysPR } from "@/lib/format/fecha";
import { useCan } from "@/hooks/use-can";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { CallbackRequestCard } from "./callback-request-card";
import { CallbackRequestDoneDialog } from "./callback-request-done-dialog";
import { CallbackRequestAddDialog } from "./callback-request-add-dialog";
import { SmsThreadList } from "@/components/comunicaciones/callcenter/sms-thread-list";

type PanelView = "calls" | "sms";
const SMS_WINDOW_DAYS = 7;

const REFRESH_MS = 60_000;

export function CallbackRequestsSheet({
  open,
  onOpenChange,
  today,
  centers,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  centers: readonly Centro[];
}) {
  const t = useTranslations("callbackRequests");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[40vw]">
        <SheetHeader className="shrink-0 border-b px-6 py-4">
          <SheetTitle>{t("title")}</SheetTitle>
        </SheetHeader>
        {open && <CallbackRequestsBody today={today} centers={centers} />}
      </SheetContent>
    </Sheet>
  );
}

function CallbackRequestsBody({ today, centers }: { today: string; centers: readonly Centro[] }) {
  const t = useTranslations("callbackRequests");
  const tRoot = useTranslations();
  const { can } = useCan();
  const canWrite = can("callcenter.missed.work") || can("callcenter.missed.assign");
  const [view, setView] = React.useState<PanelView>("calls");
  const [filter, setFilter] = React.useState<CallbackRequestFilter>("pending");
  const [category, setCategory] = React.useState<CallbackRequestCategory>("callback");
  const managementRes = useResource(() => listCallbackRequests("pending", { limit: 1, category: "management" }), []);
  const managementCount = managementRes.state.kind === "ok" ? managementRes.state.data.pagination.total : 0;
  const [doneFor, setDoneFor] = React.useState<CallbackRequest | null>(null);
  const [adding, setAdding] = React.useState(false);
  const { state, refresh } = useResource(() => listCallbackRequests(filter, { limit: 200, category }), [filter, category]);
  const centerIdsKey = centers.map((c) => c.id).join(",");
  const smsRes = useResource(
    () =>
      listSmsMessages(
        { desde: inDaysPR(-SMS_WINDOW_DAYS), hasta: today, limit: 200 },
        centers.map((c) => c.id),
      ).then((page) => page.items),
    [view === "sms", today, centerIdsKey],
  );

  React.useEffect(() => {
    const id = window.setInterval(refresh, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const centerNames = new Map(centers.map((c) => [c.id, c.name]));
  const groups = state.kind === "ok" ? groupCallbackRequests(state.data.items, today) : [];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-6 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            ariaLabel={t("view.label")}
            value={view}
            onChange={setView}
            options={[
              { value: "calls", label: t("view.calls") },
              { value: "sms", label: t("view.sms") },
            ]}
          />
          {view === "calls" && (
            <SegmentedControl
              ariaLabel={t("category.label")}
              value={category}
              onChange={setCategory}
              options={[
                { value: "callback", label: t("category.callback") },
                { value: "management", label: t("category.managementCount", { count: managementCount }) },
              ]}
            />
          )}
          {view === "calls" && (
            <SegmentedControl
              ariaLabel={t("title")}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "pending", label: t("filter.pending") },
                { value: "done", label: t("filter.done") },
                { value: "all", label: t("filter.all") },
              ]}
            />
          )}
        </div>
        {canWrite && (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <HugeiconsIcon icon={Add01Icon} className="size-3.5" />
            {t("action.add")}
          </Button>
        )}
      </div>

      {view === "sms" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {smsRes.state.kind === "loading" && <LoadingPanel rows={3} />}
          {smsRes.state.kind === "fail" && <ErrorState message={apiErrorLabel(smsRes.state.error, tRoot)} />}
          {smsRes.state.kind === "ok" && <SmsThreadList messages={smsRes.state.data} />}
        </div>
      ) : (
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
        {state.kind === "loading" && <LoadingPanel rows={3} />}
        {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
        {state.kind === "ok" && state.data.items.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
        {groups.map((g) => (
          <section key={`${g.kind}-${g.date ?? "none"}`} className="space-y-2">
            <h3 className={g.kind === "overdue" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-foreground"}>
              {t(`group.${g.kind}`)}
              {g.date && (g.kind === "date" || g.kind === "overdue") && (
                <span className="ml-2 font-normal text-muted-foreground tabular-nums">{g.date}</span>
              )}
            </h3>
            <ul className="space-y-2">
              {g.items.map((item) => (
                <CallbackRequestCard
                  key={item.id}
                  item={item}
                  overdue={g.kind === "overdue"}
                  centerName={item.centerId ? (centerNames.get(item.centerId) ?? null) : null}
                  canWrite={canWrite}
                  onDone={() => setDoneFor(item)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      )}

      {doneFor && (
        <CallbackRequestDoneDialog
          key={doneFor.id}
          item={doneFor}
          onClose={() => setDoneFor(null)}
          onChanged={refresh}
        />
      )}
      {adding && (
        <CallbackRequestAddDialog
          centers={centers}
          onClose={() => setAdding(false)}
          onChanged={refresh}
        />
      )}
    </>
  );
}
