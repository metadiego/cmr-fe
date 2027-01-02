"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

import type { CallbackRequest } from "@/lib/api/callback-requests";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CallbackRequestBookDialog } from "./callback-request-book-dialog";

export function CallbackRequestCard({
  item,
  overdue,
  centerName,
  canWrite,
  onDone,
}: {
  item: CallbackRequest;
  overdue: boolean;
  centerName: string | null;
  canWrite: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("callbackRequests");
  const format = useFormatter();
  const pending = item.status === "pending";
  const [booking, setBooking] = React.useState(false);
  function copyNumber(number: string) {
    navigator.clipboard
      .writeText(number)
      .then(() => toast.success(t("copied")))
      .catch(() => toast.error(t("copyFailed")));
  }
  const details = [item.service, centerName ?? t("noCenter")].filter(Boolean).join(" · ");

  return (
    <li className="space-y-2 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{item.name || t("noName")}</p>
          <div className="flex items-center gap-2">
            <a href={`tel:${item.number}`} className="font-mono text-sm tabular-nums text-muted-foreground hover:underline">
              {item.number}
            </a>
            <button
              type="button"
              title={t("copy")}
              aria-label={t("copy")}
              onClick={() => copyNumber(item.number)}
              className="text-muted-foreground hover:text-foreground"
            >
              <HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {overdue && <span className="text-xs font-medium text-destructive">{t("group.overdue")}</span>}
          {item.category === "management" && <Badge variant="secondary">{t("category.management")}</Badge>}
          <Badge variant="outline">{t(`channel.${item.channel}`)}</Badge>
        </div>
      </div>

      <p className="text-sm text-foreground">{item.reason || t("noReason")}</p>
      <p className="text-xs text-muted-foreground">
        {details} · {format.relativeTime(new Date(item.createdAt), new Date())}
      </p>

      {!pending && (
        <p className="text-xs text-muted-foreground">
          {t("closedBy", {
            name: item.doneByName ?? "—",
            time: item.doneAt ? format.dateTime(new Date(item.doneAt), "dateAndTime") : "—",
          })}
          {item.doneNote && <span className="block text-foreground">{item.doneNote}</span>}
        </p>
      )}

      {pending && canWrite && (
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={() => setBooking(true)}>
            <HugeiconsIcon icon={Calendar03Icon} className="size-3.5" />
            {t("action.book")}
          </Button>
          <Button variant="outline" size="sm" onClick={onDone}>
            <HugeiconsIcon icon={Tick02Icon} className="size-3.5" />
            {t("action.done")}
          </Button>
        </div>
      )}
      {booking && <CallbackRequestBookDialog item={item} onClose={() => setBooking(false)} />}
    </li>
  );
}
