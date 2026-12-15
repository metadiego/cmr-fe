"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";

import { removeFromDeskList, type DeskListToday } from "@/lib/api/desk-lists";
import { toastError } from "@/lib/api/errors";
import { useCan } from "@/hooks/use-can";
import { deskListIcon, deskListColorClass } from "@/components/desk-lists/registry";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/kit/panel";
import { cn } from "@/lib/utils";

// The billing viewer's side panel (cmr-be #822, handoff .personal/handoff-visor-farmacia-en-facturacion.md):
// one desk list's patients, already in the BE's own attention order — never re-sorted. The checkbox
// removes someone once they've been attended; read-only (disabled, not hidden) without desk_lists.write.
export function DeskListViewerSheet({
  list,
  centerId,
  onClose,
  onChanged,
}: {
  list: DeskListToday;
  centerId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("deskLists");
  const tRoot = useTranslations();
  const format = useFormatter();
  const { can } = useCan();
  const writable = can("desk_lists.write");
  const [busy, setBusy] = React.useState<string | null>(null);
  const label = tRoot.has(list.labelKey) ? tRoot(list.labelKey) : list.slug;

  async function remove(patientId: string) {
    setBusy(patientId);
    try {
      await removeFromDeskList(list.slug, patientId, centerId);
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={deskListIcon(list.icon)} className={cn("size-4", deskListColorClass(list.color))} />
            {label}
          </SheetTitle>
          <SheetDescription>{t("viewerCount", { n: list.patients.length })}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-2 px-4 pb-4">
          {list.patients.length === 0 ? (
            <EmptyState>{t("viewerEmpty")}</EmptyState>
          ) : (
            <ul className="divide-y rounded-md border">
              {list.patients.map((p) => (
                <li key={p.patientId} className="flex items-center gap-3 px-3 py-2.5">
                  <Checkbox
                    checked
                    disabled={!writable || busy === p.patientId}
                    onCheckedChange={(v) => !v && remove(p.patientId)}
                    aria-label={t("viewerRemove")}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{p.patient.name || "—"}</span>
                      {p.patient.medicalRecordNumber && (
                        <span className="text-[11px] text-muted-foreground">#{p.patient.medicalRecordNumber}</span>
                      )}
                      {!p.inClinic && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {t("viewerPharmacyOnly")}
                        </span>
                      )}
                      {p.source === "booking" && (
                        <span className="rounded bg-info/10 px-1.5 py-0.5 text-[10px] font-medium text-info">
                          {t("viewerBooked")}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {t("viewerEnteredAt", { time: format.dateTime(new Date(p.addedAt), "time") })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
