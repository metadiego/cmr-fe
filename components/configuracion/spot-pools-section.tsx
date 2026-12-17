"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";

import { createSpotPool, listSpotPools, updateSpotPool, type SpotPool } from "@/lib/api/availability-model";
import { listResources, type Resource } from "@/lib/api/resources";
import { ApiError } from "@/lib/api/types";
import { missingFields } from "@/lib/forms/missing";
import { useResource } from "@/hooks/use-resource";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { StatusBadge } from "@/components/kit/status-badge";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useConfirm } from "@/components/kit/confirm-host";
import { TimeWindowsSection } from "@/components/configuracion/time-windows-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// «Spot pools» tab of Configuración › Recursos (handoff therapy-availability-setup-handoff.md §1, §2.1):
// the rooms/chairs/beds therapies compete for, in the center picked on screen. A pool is never deleted
// (retire = active false). Below the list, the time windows of the picked pool: they stay on
// /resources/time-windows and their resourceId IS the pool's id.
export function SpotPoolsSection({
  centerId,
  centroId,
  canWrite,
}: {
  /** The center picked on screen (always named to the new endpoints). */
  centerId: string;
  /** The same center for the old endpoints (undefined = the session's), as the rest of the screen. */
  centroId?: string;
  canWrite: boolean;
}) {
  const t = useTranslations("resources.setup.pools");
  const tRoot = useTranslations();
  const pools = useResource<SpotPool[]>(() => listSpotPools(centerId), [centerId]);
  // Time windows still look their owner up among the old resources: only a pool that came from one
  // (same id) can have windows today.
  const resources = useResource<Resource[]>(() => listResources(centroId).catch(() => []), [centroId]);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<SpotPool | "new" | null>(null);
  const confirm = useConfirm();

  const list = pools.state.kind === "ok" ? pools.state.data : [];
  const pool = list.find((p) => p.id === picked) ?? list.find((p) => p.active) ?? null;

  const toggle = useSubmit(
    async (p: SpotPool) => updateSpotPool(p.id, { active: !p.active }, centerId),
    {
      onSuccess: (p) => {
        toast.success(p.active ? t("reactivated") : t("retired"));
        pools.refresh();
      },
      onError: (err) => inUseError(err, tRoot),
    },
  );
  async function retire(p: SpotPool) {
    if (!(await confirm({ title: t("retireTitle", { name: p.name }), description: t("retireBody"), confirmLabel: t("retire"), destructive: true }))) return;
    await toggle.submit(p);
  }

  return (
    <div className="space-y-6">
      <Panel
        title={t("title")}
        description={t("description")}
        actions={canWrite ? <Button size="sm" onClick={() => setEditing("new")}>{t("add")}</Button> : undefined}
      >
        {pools.state.kind === "loading" ? (
          <LoadingPanel rows={3} />
        ) : pools.state.kind === "fail" ? (
          <div className="p-5"><ErrorState message={pools.state.message} /></div>
        ) : list.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colName")}</Th>
                <Th right>{t("colSpots")}</Th>
                <Th>{t("colStatus")}</Th>
                {canWrite && <Th><span className="sr-only">{t("colActions")}</span></Th>}
              </>
            }
          >
            {list.map((p) => (
              <tr
                key={p.id}
                onClick={() => setPicked(p.id)}
                aria-selected={pool?.id === p.id}
                className={cn("cursor-pointer hover:bg-muted/50", pool?.id === p.id && "bg-muted/60", !p.active && "text-muted-foreground")}
              >
                <Td className="font-medium">{p.name}</Td>
                <Td className="text-right tabular-nums">{p.spots}</Td>
                <Td><StatusBadge kind="spotPool" value={p.active ? "active" : "inactive"} /></Td>
                {canWrite && (
                  <Td className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={t("colActions")} title={t("colActions")} onClick={(e) => e.stopPropagation()}>
                          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(p)}>{t("edit")}</DropdownMenuItem>
                        {p.active ? (
                          <DropdownMenuItem className="text-destructive" onSelect={() => retire(p)}>{t("retire")}</DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => toggle.submit(p)}>{t("reactivate")}</DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </Td>
                )}
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>

      {pools.state.kind === "ok" && list.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">{pool ? t("windowsTitle", { name: pool.name }) : t("pick")}</h2>
          {pool && resources.state.kind === "loading" && <LoadingPanel rows={2} />}
          {pool && resources.state.kind === "ok" && (
            resources.state.data.some((r) => r.id === pool.id) ? (
              <TimeWindowsSection
                centroId={centroId}
                centerId={centerId}
                puedeEscribir={canWrite}
                pool={{ id: pool.id, name: pool.name, capacity: pool.spots }}
              />
            ) : (
              <Panel><EmptyState>{t("windowsNotYet")}</EmptyState></Panel>
            )
          )}
        </section>
      )}

      {editing && (
        <SpotPoolDialog
          key={editing === "new" ? "new" : editing.id}
          record={editing === "new" ? null : editing}
          centerId={centerId}
          onClose={() => setEditing(null)}
          onSaved={(p) => {
            setEditing(null);
            setPicked(p.id);
            pools.refresh();
          }}
        />
      )}
    </div>
  );
}

// 400 resources.spotPool.inUse names the therapies (slugs) whose active recipe uses the pool.
function inUseError(err: unknown, t: ReturnType<typeof useTranslations>): boolean {
  if (!(err instanceof ApiError) || err.labelKey !== "resources.spotPool.inUse") return false;
  const services = Array.isArray(err.data?.services) ? (err.data.services as unknown[]).filter((s) => typeof s === "string") : [];
  toast.error(t("resources.spotPool.inUse", { services: services.join(", ") || "—" }));
  return true;
}

function SpotPoolDialog({
  record,
  centerId,
  onClose,
  onSaved,
}: {
  record: SpotPool | null;
  centerId: string;
  onClose: () => void;
  onSaved: (p: SpotPool) => void;
}) {
  const t = useTranslations("resources.setup.pools");
  const [form, setForm] = useDialogForm(() => ({ name: record?.name ?? "", spots: record ? String(record.spots) : "1" }), true, record?.id);
  const missing = missingFields([
    [t("fName"), !!form.name.trim()],
    [t("fSpots"), !!form.spots.trim()],
  ]);
  const spotsInvalid = !!form.spots.trim() && !(/^\d+$/.test(form.spots.trim()) && Number(form.spots) >= 1);
  const { submitting, submit } = useSubmit(
    () => {
      const body = { name: form.name.trim(), spots: Number(form.spots) };
      return record ? updateSpotPool(record.id, body, centerId) : createSpotPool(body, centerId);
    },
    { successMessage: record ? t("updated") : t("created"), onSuccess: onSaved },
  );
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={record ? t("editTitle") : t("createTitle")}
      onSubmit={() => submit()}
      submitting={submitting}
      missing={missing}
      blocked={spotsInvalid}
      reason={spotsInvalid ? t("spotsInvalid") : null}
    >
      <Field label={t("fName")} htmlFor="pool-name" required>
        <Input id="pool-name" value={form.name} onChange={(e) => setForm({ name: e.target.value })} maxLength={80} />
      </Field>
      <Field label={t("fSpots")} htmlFor="pool-spots" hint={t("fSpotsHint")} required>
        <Input id="pool-spots" value={form.spots} onChange={(e) => setForm({ spots: e.target.value })} inputMode="numeric" className="w-28 tabular-nums" />
      </Field>
    </FormDialog>
  );
}
