"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { CallMissed02Icon } from "@hugeicons/core-free-icons";

import { getMissedAssignedSummary, type MissedAssignedSummary } from "@/lib/api/callcenter-missed-assigned";
import { missedAssignedBadgeCount } from "@/lib/comunicaciones/callcenter-dashboard";
import { SUPERVISION_DIALOG_CLASS } from "@/lib/comunicaciones/callcenter-supervision-dialog";
import { useCan } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CallcenterMissedAssignedPanel } from "./callcenter-missed-assigned-panel";
import { CallcenterSupervisionPanel } from "./callcenter-supervision-panel";
import { CallcenterDoNotCallPanel } from "./callcenter-do-not-call-panel";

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
  const canReadAll = can("callcenter.read");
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
      {canAssign ? (
        // Managers/admins get the supervision dashboard (cmr-be #915, handoff-callcenter-perdidas-
        // supervision.md): a full-viewport dialog (no margins, the whole screen) with "Supervisión" as
        // the own new dashboard and "Lista" mounting the EXACT panel below, unchanged — the manager
        // never loses the reassign/mark-done list they already have.
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) refreshSummary();
          }}
        >
          <DialogContent className={SUPERVISION_DIALOG_CLASS}>
            <Tabs defaultValue="supervision" className="flex min-h-0 flex-1 flex-col gap-0">
              {/* grid, not flex+justify-between: a 3-column grid keeps the tabs TRULY centered
                  regardless of the title's length, and the empty right column (plus pr-14, wider
                  than the close button's own `top-4 right-4` footprint) keeps them clear of the X
                  (owner feedback, handoff-perdidas-supervision-pantalla-completa.md). */}
              <DialogHeader className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 space-y-0 border-b py-3 pr-14 pl-6 text-left">
                <DialogTitle className="justify-self-start">{t("missed.title")}</DialogTitle>
                <TabsList className="justify-self-center">
                  <TabsTrigger value="supervision">{t("supervision.tabSupervision")}</TabsTrigger>
                  <TabsTrigger value="list">{t("supervision.tabList")}</TabsTrigger>
                  <TabsTrigger value="doNotCall">{t("supervision.tabDoNotCall")}</TabsTrigger>
                </TabsList>
                <span aria-hidden className="justify-self-end" />
              </DialogHeader>
              <TabsContent value="supervision" className="min-h-0 flex-1 overflow-y-auto">
                {open && <CallcenterSupervisionPanel />}
              </TabsContent>
              <TabsContent value="list" className="min-h-0 flex-1 overflow-y-auto px-1 pb-1">
                <div className="space-y-1.5 px-4 pt-4 text-left">
                  {count > 0 && <p className="text-sm font-medium text-primary">{t("missed.remaining", { n: count })}</p>}
                  <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-foreground">{t("missed.motivation")}</p>
                  <p className="text-xs text-muted-foreground">{t("missed.action.contactedHelp")}</p>
                </div>
                {open && (
                  <CallcenterMissedAssignedPanel
                    summary={summary}
                    canAssign={canAssign}
                    showOperators={canAssign || canReadAll}
                    allowBookFromRow={allowBookFromRow}
                    onAnyAction={refreshSummary}
                    onBook={() => setOpen(false)}
                  />
                )}
              </TabsContent>
              <TabsContent value="doNotCall" className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4">
                {open && <CallcenterDoNotCallPanel />}
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      ) : (
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) refreshSummary();
          }}
        >
          {/* A Sheet was too narrow for the operator to see the whole list at once (handoff
              perdidas-asignadas-modal-y-textos) — almost full-screen, with its own scroll below the
              fixed title/message/counter so those never scroll out of view. */}
          <DialogContent className="flex h-[90vh] w-full max-w-[calc(100%-2rem)] flex-col gap-3 overflow-hidden sm:max-w-6xl">
            <DialogHeader className="shrink-0 space-y-1.5 text-left">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <DialogTitle>{t("missed.title")}</DialogTitle>
                {count > 0 && <span className="text-sm font-medium text-primary">{t("missed.remaining", { n: count })}</span>}
              </div>
              <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-foreground">{t("missed.motivation")}</p>
              {/* Nobody used «Contactado» before (0 of 847) — a line seen once on open beats a hover
                  tooltip nobody hovers (handoff perdidas-asignadas-modal-y-textos). */}
              <p className="text-xs text-muted-foreground">{t("missed.action.contactedHelp")}</p>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1">
              {open && (
                <CallcenterMissedAssignedPanel
                  summary={summary}
                  canAssign={canAssign}
                  showOperators={canAssign || canReadAll}
                  allowBookFromRow={allowBookFromRow}
                  onAnyAction={refreshSummary}
                  onBook={() => setOpen(false)}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
