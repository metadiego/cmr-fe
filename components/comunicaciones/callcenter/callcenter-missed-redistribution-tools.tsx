"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getMissedDistribution,
  postMissedMove,
  postMissedReassignStale,
  type MissedDistributionOperator,
  type MissedMoveResult,
  type MissedReassignStaleResult,
} from "@/lib/api/callcenter-missed-distribution";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RecordTable, Th, Td, EmptyState, LoadingPanel, ErrorState } from "@/components/kit/panel";

// cmr-be #917, handoff-perdidas-pesos-y-reasignacion.md §3/§4: the two manager-only redistribution
// tools over an assigned number's operator — both irreversible/outward (they move someone else's
// assignments), so rule 8 applies: `onSubmit={() => {}}` + `actions`, never Enter alone. Each fetches
// `distribution` itself (cheap GET) rather than taking it as a prop, so this stays mountable wherever
// a manager needs it (today: the supervision dashboard's filter bar) without the caller wiring state.
export function CallcenterMissedRedistributionTools({ onApplied }: { onApplied: () => void }) {
  const { state } = useResource(() => getMissedDistribution(), []);
  const distribution = state.kind === "ok" ? state.data : null;

  return (
    <div className="flex items-center gap-2">
      <ReassignStaleButton staleDays={distribution?.staleDays ?? 0} onApplied={onApplied} />
      <MoveNumbersButton operators={distribution?.operators ?? []} onApplied={onApplied} />
    </div>
  );
}

type PreviewState<T> = { kind: "loading" } | { kind: "ok"; data: T } | { kind: "fail"; message: string };

function ReassignStaleButton({ staleDays, onApplied }: { staleDays: number; onApplied: () => void }) {
  const t = useTranslations("callcenter.supervision.redistribution");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<PreviewState<MissedReassignStaleResult> | null>(null);

  function load() {
    setPreview({ kind: "loading" });
    postMissedReassignStale(true)
      .then((data) => setPreview({ kind: "ok", data }))
      .catch((err) => setPreview({ kind: "fail", message: apiErrorLabel(err, tRoot) }));
  }

  const { submitting, submit } = useSubmit(() => postMissedReassignStale(false), {
    onSuccess: (r) => {
      toast.success(t("preview.applied", { moved: r.moved }));
      setOpen(false);
      onApplied();
    },
  });

  const ok = preview?.kind === "ok" ? preview.data : null;
  const blocked = !ok || ok.moves.length === 0;
  const reason = preview?.kind === "loading" ? tRoot("common.loading") : ok && ok.moves.length === 0 ? t("preview.empty") : null;

  return (
    <>
      <Tooltip content={staleDays === 0 ? t("reassignStaleOff") : undefined}>
        <span>
          <Button
            variant="outline"
            size="sm"
            disabled={staleDays === 0}
            onClick={() => {
              setOpen(true);
              load();
            }}
          >
            {t("reassignStale")}
          </Button>
        </span>
      </Tooltip>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        size="lg"
        title={t("preview.title")}
        onSubmit={() => {}}
        actions={[{ label: t("preview.apply"), onClick: () => submit(), busy: submitting }]}
        submitting={submitting}
        blocked={blocked}
        reason={reason}
      >
        {preview?.kind === "loading" && <LoadingPanel rows={4} />}
        {preview?.kind === "fail" && <ErrorState message={preview.message} />}
        {ok && (
          <>
            {ok.moves.length === 0 ? (
              <EmptyState>{t("preview.empty")}</EmptyState>
            ) : (
              <RecordTable
                head={
                  <>
                    <Th>{t("preview.col.number")}</Th>
                    <Th>{t("preview.col.day")}</Th>
                    <Th>{t("preview.col.from")}</Th>
                    <Th>{t("preview.col.to")}</Th>
                  </>
                }
              >
                {ok.moves.map((m) => (
                  <tr key={m.assignmentId}>
                    <Td className="tabular-nums">{m.number}</Td>
                    <Td>{m.day}</Td>
                    <Td>{m.fromStaffName ?? "—"}</Td>
                    <Td>{m.toStaffName ?? "—"}</Td>
                  </tr>
                ))}
              </RecordTable>
            )}
            {ok.remaining > 0 && (
              <p className="text-sm text-muted-foreground">{t("preview.remaining", { remaining: ok.remaining, staleMaxPerPass: ok.staleMaxPerPass })}</p>
            )}
            {ok.skipped.length > 0 && <p className="text-sm text-muted-foreground">{t("preview.skipped", { n: ok.skipped.length })}</p>}
            <p className="text-xs text-muted-foreground">{t("preview.note")}</p>
          </>
        )}
      </FormDialog>
    </>
  );
}

function MoveNumbersButton({ operators, onApplied }: { operators: readonly MissedDistributionOperator[]; onApplied: () => void }) {
  const t = useTranslations("callcenter.supervision.redistribution");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const [fromStaffId, setFromStaffId] = React.useState("");
  const [toStaffId, setToStaffId] = React.useState("");
  const [preview, setPreview] = React.useState<PreviewState<MissedMoveResult> | null>(null);

  const eligibleTo = operators.filter((o) => o.eligible && o.staffId !== fromStaffId);
  const canPreview = !!fromStaffId && !!toStaffId && fromStaffId !== toStaffId;

  function reset() {
    setFromStaffId("");
    setToStaffId("");
    setPreview(null);
  }

  // Reset to "loading" (or clear) the moment the selection changes, during render rather than
  // inside the effect below — the same pattern hooks/use-resource.ts uses for its own `depsKey`
  // change — so the effect itself only ever calls setPreview from inside .then()/.catch(), never
  // synchronously at its top (react-hooks/set-state-in-effect).
  const selectionKey = `${fromStaffId}|${toStaffId}`;
  const [prevSelectionKey, setPrevSelectionKey] = React.useState(selectionKey);
  if (selectionKey !== prevSelectionKey) {
    setPrevSelectionKey(selectionKey);
    setPreview(canPreview ? { kind: "loading" } : null);
  }

  React.useEffect(() => {
    if (!canPreview) return;
    let active = true;
    postMissedMove({ fromStaffId, toStaffId, dryRun: true })
      .then((data) => {
        if (active) setPreview({ kind: "ok", data });
      })
      .catch((err: unknown) => {
        if (active) setPreview({ kind: "fail", message: apiErrorLabel(err, tRoot) });
      });
    return () => {
      active = false;
    };
  }, [canPreview, fromStaffId, toStaffId, tRoot]);

  const { submitting, submit } = useSubmit(() => postMissedMove({ fromStaffId, toStaffId, dryRun: false }), {
    onSuccess: (r) => {
      toast.success(t("moveDialog.applied", { moved: r.moved }));
      setOpen(false);
      reset();
      onApplied();
    },
  });

  const ok = preview?.kind === "ok" ? preview.data : null;
  const sameOperator = !!fromStaffId && fromStaffId === toStaffId;
  const blocked = !fromStaffId || !toStaffId || sameOperator || !ok || ok.moves.length === 0;
  const reason = sameOperator
    ? t("moveDialog.sameOperator")
    : preview?.kind === "loading"
      ? tRoot("common.loading")
      : ok && ok.moves.length === 0
        ? t("moveDialog.empty")
        : null;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        {t("move")}
      </Button>
      <FormDialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) reset();
        }}
        size="lg"
        title={t("moveDialog.title")}
        onSubmit={() => {}}
        actions={[{ label: t("moveDialog.apply"), onClick: () => submit(), busy: submitting }]}
        submitting={submitting}
        blocked={blocked}
        reason={reason}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("moveDialog.from")} htmlFor="missed-move-from">
            <Select value={fromStaffId} onValueChange={setFromStaffId}>
              <SelectTrigger id="missed-move-from"><SelectValue placeholder={t("moveDialog.fromPlaceholder")} /></SelectTrigger>
              <SelectContent>
                {operators.map((o) => (
                  <SelectItem key={o.staffId} value={o.staffId}>
                    {o.staffName ?? o.staffId}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("moveDialog.to")} htmlFor="missed-move-to">
            <Select value={toStaffId} onValueChange={setToStaffId}>
              <SelectTrigger id="missed-move-to"><SelectValue placeholder={t("moveDialog.toPlaceholder")} /></SelectTrigger>
              <SelectContent>
                {eligibleTo.map((o) => (
                  <SelectItem key={o.staffId} value={o.staffId}>
                    {o.staffName ?? o.staffId}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">{t("moveDialog.hint")}</p>
        {preview?.kind === "loading" && <LoadingPanel rows={4} />}
        {preview?.kind === "fail" && <ErrorState message={preview.message} />}
        {ok && (
          <>
            <p className="text-sm font-medium">{t("moveDialog.total", { n: ok.moves.length })}</p>
            {ok.moves.length === 0 ? (
              <EmptyState>{t("moveDialog.empty")}</EmptyState>
            ) : (
              <RecordTable
                head={
                  <>
                    <Th>{t("moveDialog.col.number")}</Th>
                    <Th>{t("moveDialog.col.day")}</Th>
                  </>
                }
              >
                {ok.moves.map((m) => (
                  <tr key={m.assignmentId}>
                    <Td className="tabular-nums">{m.number}</Td>
                    <Td>{m.day}</Td>
                  </tr>
                ))}
              </RecordTable>
            )}
          </>
        )}
      </FormDialog>
    </>
  );
}
