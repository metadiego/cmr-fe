"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { CallMissed02Icon } from "@hugeicons/core-free-icons";

import { getMissedAssignedSummary, type MissedAssignedSummary } from "@/lib/api/callcenter";
import { missedAssignedBadgeCount } from "@/lib/comunicaciones/callcenter-dashboard";
import { useCan } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CallcenterMissedAssignedPanel } from "./callcenter-missed-assigned-panel";

// Handoff "perdidas asignadas" (cmr-be #900): ONE shared button+bubble+panel, mounted in two headers
// (/scheduling/booked next to «Exportar», /scheduling/appointments left of «Configuración») so the
// missed-calls follow-up list is never duplicated across screens. Gated on callcenter.missed.work OR
// callcenter.missed.assign — renders nothing for anyone with neither (handoff, hard requirement).
// Refreshes the bubble on mount and whenever the panel closes (handoff, explicit) — never polls, the
// summary itself takes 1-3s to compute a 30-day window.
export function CallcenterMissedAssignedButton({ allowBookFromRow = false }: { allowBookFromRow?: boolean }) {
  const t = useTranslations("callcenter");
  const { can, ready } = useCan();
  const canWork = can("callcenter.missed.work");
  const canAssign = can("callcenter.missed.assign");
  const [open, setOpen] = React.useState(false);
  const [summary, setSummary] = React.useState<MissedAssignedSummary | null>(null);

  const refreshSummary = React.useCallback(() => {
    getMissedAssignedSummary(null)
      .then(setSummary)
      .catch(() => setSummary(null));
  }, []);

  React.useEffect(() => {
    if (ready && (canWork || canAssign)) refreshSummary();
  }, [ready, canWork, canAssign, refreshSummary]);

  if (!ready || (!canWork && !canAssign)) return null;

  const count = summary ? missedAssignedBadgeCount(summary) : 0;

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <HugeiconsIcon icon={CallMissed02Icon} className="size-4" />
        {t("missed.button")}
        {count > 0 && (
          <span
            aria-label={`${t("missed.button")}: ${count}`}
            className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-sm bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums"
          >
            {count}
          </span>
        )}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) refreshSummary();
        }}
      >
        <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-4xl">
          <SheetHeader>
            <SheetTitle>{t("missed.title")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
            {open && (
              <CallcenterMissedAssignedPanel
                summary={summary}
                canAssign={canAssign}
                allowBookFromRow={allowBookFromRow}
                onAnyAction={refreshSummary}
                onBook={() => setOpen(false)}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
