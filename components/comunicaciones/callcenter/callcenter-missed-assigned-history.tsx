"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  HistoryIcon,
  UserAdd01Icon,
  UserSwitchIcon,
  CallOutgoing01Icon,
  CallIncoming01Icon,
  Tick02Icon,
  Cancel01Icon,
  Undo02Icon,
  UserCheck01Icon,
  Calendar03Icon,
  Wallet02Icon,
} from "@hugeicons/core-free-icons";
import { Badge } from "@/components/ui/badge";

import {
  getMissedAssignmentEvents,
  type MissedAssignedItem,
  type MissedAssignmentEvent,
  type MissedAssignmentEventKind,
} from "@/lib/api/callcenter-missed-assigned";
import { formatCallTimestamp, undoneEventIds } from "@/lib/comunicaciones/callcenter-dashboard";
import { apiErrorLabel } from "@/lib/api/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";

const KIND_ICON: Record<MissedAssignmentEventKind, typeof HistoryIcon> = {
  assigned: UserAdd01Icon,
  reassigned: UserSwitchIcon,
  called_back: CallOutgoing01Icon,
  called_in: CallIncoming01Icon,
  contacted: Tick02Icon,
  done: Cancel01Icon,
  undone: Undo02Icon,
  registered: UserCheck01Icon,
  booked: Calendar03Icon,
  portfolio_claimed: Wallet02Icon,
};

const PBX_LABEL_KEY: Record<string, string> = {
  "ucm-bayamon": "pbxUcm",
  "3cx": "pbx3cx",
  "vapi-marypili": "pbxMarypili",
};

type FetchState =
  | { kind: "loading" }
  | { kind: "ok"; data: MissedAssignmentEvent[] }
  | { kind: "fail"; error: unknown };

// cmr-be #902, handoff-callcenter-perdidas-bitacora.md §1: the detail line per `kind`, built from the
// handoff's own "Detalle" table — composed text, not a single interpolated labelKey, so each piece
// (a name, a reason, an outcome) stays separately translatable.
function EventDetail({ event }: { event: MissedAssignmentEvent }) {
  const t = useTranslations("callcenter");

  switch (event.kind) {
    case "assigned":
      return (
        <>
          {event.staffName ?? "—"}
          {event.outcome === "portfolio_owner" || event.outcome === "equal_split" ? (
            <span className="ml-1.5 text-muted-foreground">· {t(`missed.reason.${event.outcome}`)}</span>
          ) : null}
        </>
      );
    case "reassigned":
      return (
        <>
          {event.fromStaffName ?? "—"} → {event.staffName ?? "—"}
          {(event.outcome === "reassigned" || event.outcome === "stale_reassigned") && (
            <span className="ml-1.5 text-muted-foreground">· {t(`missed.reason.${event.outcome}`)}</span>
          )}
          {event.byStaffName && <span className="text-muted-foreground"> · {t("missed.event.by", { staff: event.byStaffName })}</span>}
        </>
      );
    case "called_back":
      return (
        <>
          {event.staffName ?? "—"}
          {event.extension && (
            <span className="text-muted-foreground"> (ext. {event.extension}{event.pbx && PBX_LABEL_KEY[event.pbx] ? `, ${t(PBX_LABEL_KEY[event.pbx])}` : ""})</span>
          )}
          {(event.outcome === "answered" || event.outcome === "not_answered") && (
            <span className="ml-1.5 text-muted-foreground">· {t(`missed.outcome.${event.outcome}`)}</span>
          )}
        </>
      );
    case "called_in":
      return (
        <>
          {event.pbx === "vapi-marypili" ? t("missed.booked_by.assistant") : t("missed.colSource")}
          {(event.outcome === "answered" || event.outcome === "not_answered") && (
            <span className="ml-1.5 text-muted-foreground">· {t(`missed.outcome.${event.outcome}`)}</span>
          )}
        </>
      );
    case "contacted":
      return (
        <>
          {event.staffName ?? "—"}
          {event.byStaffName && event.byStaffName !== event.staffName && (
            <span className="text-muted-foreground"> · {t("missed.event.by", { staff: event.byStaffName })}</span>
          )}
          {event.note && <span className="block text-muted-foreground">{event.note}</span>}
        </>
      );
    case "done":
      return (
        <>
          {event.outcome === "outbound_call" ? (
            <Badge variant="outline" className="gap-1">
              <HugeiconsIcon icon={CallOutgoing01Icon} className="size-3" />
              {t("missed.status.autoWorkedBy", { staff: event.staffName ?? "—" })}
            </Badge>
          ) : (
            (event.staffName ?? "—")
          )}
          {event.note && <span className="block text-muted-foreground">{event.note}</span>}
        </>
      );
    case "undone": {
      const outcomeKey = event.outcome === "contacted" || event.outcome === "done" ? `missed.event.${event.outcome}` : null;
      return (
        <>
          {t("missed.event.by", { staff: event.byStaffName ?? "—" })}
          {outcomeKey && <span className="text-muted-foreground"> · {t(outcomeKey)}</span>}
        </>
      );
    }
    case "registered":
      return event.patientId ? (
        <a href={`/patients/${event.patientId}`} className="text-primary hover:underline">
          {t("colPatient")}
        </a>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    case "booked": {
      const bookedByKey =
        event.outcome === "operator" || event.outcome === "assistant" || event.outcome === "front_desk" || event.outcome === "other"
          ? `missed.booked_by.${event.outcome}`
          : null;
      return (
        <>
          {bookedByKey && t(bookedByKey)}
          {event.staffName && <span className="text-muted-foreground"> · {event.staffName}</span>}
          {event.patientId && (
            <a href={`/scheduling/appointments?patient=${encodeURIComponent(event.patientId)}`} className="ml-1.5 text-primary hover:underline">
              {t("missed.action.book")}
            </a>
          )}
        </>
      );
    }
    case "portfolio_claimed":
      return <>{event.staffName ?? "—"}</>;
  }
}

function HistoryTimeline({ item, locale }: { item: Pick<MissedAssignedItem, "assignmentId" | "number">; locale: "es" | "en" }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const [state, setState] = React.useState<FetchState>({ kind: "loading" });

  React.useEffect(() => {
    let active = true;
    getMissedAssignmentEvents(item.assignmentId ? { assignmentId: item.assignmentId } : { number: item.number })
      .then((data) => {
        if (active) setState({ kind: "ok", data: data.events });
      })
      .catch((error: unknown) => {
        if (active) setState({ kind: "fail", error });
      });
    return () => {
      active = false;
    };
  }, [item.assignmentId, item.number]);

  if (state.kind === "loading") return <LoadingPanel rows={4} />;
  if (state.kind === "fail") return <ErrorState message={apiErrorLabel(state.error, tRoot)} />;
  if (state.data.length === 0) return <EmptyState>{t("missed.history")}</EmptyState>;

  const struck = undoneEventIds(state.data);

  return (
    <ol className="space-y-4">
      {state.data.map((event) => (
        <li key={event.id} className={cn("flex gap-3", struck.has(event.id) && "opacity-60")}>
          <HugeiconsIcon icon={KIND_ICON[event.kind]} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className={cn("text-sm font-medium", struck.has(event.id) && "line-through")}>{t(`missed.event.${event.kind}`)}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{formatCallTimestamp(event.occurredAt, locale)}</span>
            </div>
            <div className={cn("text-sm text-foreground", struck.has(event.id) && "line-through")}>
              <EventDetail event={event} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function CallcenterMissedAssignedHistoryButton({ item }: { item: Pick<MissedAssignedItem, "assignmentId" | "number"> }) {
  const t = useTranslations("callcenter");
  const locale = useLocale() === "en" ? "en" : "es";
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Tooltip content={t("missed.history")}>
        <Button variant="ghost" size="icon-sm" aria-label={t("missed.history")} onClick={() => setOpen(true)}>
          <HugeiconsIcon icon={HistoryIcon} className="size-4" />
        </Button>
      </Tooltip>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{t("missed.history")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">{open && <HistoryTimeline item={item} locale={locale} />}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
