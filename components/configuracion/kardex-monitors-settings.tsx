"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";

import { getCentroPreferences, updateCentroPreferences } from "@/lib/api/preferences";
import { getProducto, listProductosPaged } from "@/lib/api/inventario";
import { toastError } from "@/lib/api/errors";
import { missingFields } from "@/lib/forms/missing";
import {
  monitorDuplicate,
  monitorSlug,
  readKardexMonitors,
  withKardexMonitors,
  type KardexMonitorConfig,
} from "@/lib/inventario/kardex-monitors-config";
import { useResource } from "@/hooks/use-resource";
import { useConfirm } from "@/components/kit/confirm-host";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { ProductoPicker } from "@/components/inventario/producto-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// «Monitores del kardex» of one center (cmr-be #939): which products get a monitor card in the daily
// kardex and which composite products feed it. Center preference `inventory.kardexMonitors`; each save
// re-reads the layer and merges, so nothing else in it is lost. Mount with key={centerId}.
export function KardexMonitorsSettings({ centerId, canEdit }: { centerId: string; canEdit: boolean }) {
  const t = useTranslations("kardexMonitorsConfig");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const { state, reload } = useResource(() => getCentroPreferences(centerId).then((l) => readKardexMonitors(l)), [centerId]);
  const monitors = state.kind === "ok" ? state.data : [];

  const ids = [...new Set(monitors.map((m) => m.productId))];
  const names = useResource(() => Promise.all(ids.map((id) => getProducto(id).then((p) => [id, p.name] as const).catch(() => [id, null] as const))), [ids.join(",")]);
  const nameOf = (id: string) => (names.state.kind === "ok" ? names.state.data.find(([k]) => k === id)?.[1] : null) ?? "—";

  const [editing, setEditing] = React.useState<number | null>(null);
  const [open, setOpen] = React.useState(false);

  async function save(next: KardexMonitorConfig[]) {
    const fresh = (await getCentroPreferences(centerId)) ?? {};
    await updateCentroPreferences(centerId, withKardexMonitors(fresh, next));
    reload();
  }

  async function remove(i: number) {
    if (!(await confirm({ title: t("removeConfirm"), destructive: true, confirmLabel: t("remove") }))) return;
    try {
      await save(monitors.filter((_, j) => j !== i));
      toast.success(t("saved"));
    } catch (e) {
      toastError(e, tRoot);
    }
  }

  return (
    <div className="mt-6 space-y-2 border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{t("title")}</h3>
        {canEdit && state.kind === "ok" && (
          <Button size="sm" variant="outline" onClick={() => { setEditing(null); setOpen(true); }}>
            <HugeiconsIcon icon={Add01Icon} className="size-4" />
            {t("add")}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      {state.kind === "loading" && <div className="h-12 animate-pulse rounded-md bg-muted" />}
      {state.kind === "fail" && <p className="text-sm text-destructive">{t("loadFail")}</p>}
      {state.kind === "ok" && monitors.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
      {monitors.map((m, i) => (
        <div key={`${m.productId}-${m.slug}`} className="flex items-center justify-between gap-3 rounded-md border p-3">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{m.name || m.slug}</p>
            <p className="text-xs text-muted-foreground">
              {nameOf(m.productId)} · <span className="font-mono">{m.slug}</span> ·{" "}
              {m.compositeProductIds ? t("compositeCount", { n: m.compositeProductIds.length }) : t("anyComposite")}
            </p>
          </div>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label={t("actions")} title={t("actions")}>
                  <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => { setEditing(i); setOpen(true); }}>{tRoot("common.edit")}</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => remove(i)}>{t("remove")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      ))}
      {state.kind === "ok" && (
        <MonitorDialog
          open={open}
          onOpenChange={setOpen}
          all={monitors}
          index={editing}
          onSave={async (m) => {
            const next = editing == null ? [...monitors, m] : monitors.map((x, j) => (j === editing ? m : x));
            await save(next);
          }}
        />
      )}
    </div>
  );
}

type Form = { productId: string; name: string; slug: string; any: boolean; composites: string[]; filter: string };

function MonitorDialog({
  open,
  onOpenChange,
  all,
  index,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  all: readonly KardexMonitorConfig[];
  index: number | null;
  onSave: (m: KardexMonitorConfig) => Promise<void>;
}) {
  const t = useTranslations("kardexMonitorsConfig");
  const tRoot = useTranslations();
  const current = index == null ? null : all[index];
  const [form, update] = useDialogForm<Form>(
    () => ({
      productId: current?.productId ?? "",
      name: current?.name ?? "",
      slug: current?.slug ?? "",
      any: !current?.compositeProductIds,
      composites: current?.compositeProductIds ?? [],
      filter: "",
    }),
    open,
    index == null ? "new" : String(index),
  );
  const composites = useResource(() => (open ? listProductosPaged({ class: "compuesto", limit: 500 }).then((r) => r.items) : Promise.resolve([])), [open]);
  const options = composites.state.kind === "ok" ? composites.state.data : [];
  const q = form.filter.trim().toLowerCase();
  const shown = q ? options.filter((p) => p.name.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q)) : options;

  const candidate: KardexMonitorConfig = {
    productId: form.productId,
    slug: form.slug.trim(),
    name: form.name.trim(),
    compositeProductIds: form.any ? null : form.composites,
  };
  const missing = missingFields([
    [t("field.product"), !!form.productId],
    [t("field.name"), !!candidate.name],
    [t("field.slug"), !!candidate.slug],
    [t("field.composites"), form.any || form.composites.length > 0],
  ]);
  const duplicate = !!form.productId && !!candidate.slug && monitorDuplicate(all, candidate, index);

  const { submitting, submit } = useSubmit(
    async () => {
      if (duplicate) throw new Error(t("duplicate"));
      await onSave(candidate);
      toast.success(t("saved"));
    },
    {
      onSuccess: () => onOpenChange(false),
      onError: (err) => {
        toastError(err, tRoot);
        return true;
      },
    },
  );

  function toggleComposite(id: string, on: boolean) {
    update({ composites: on ? [...form.composites, id] : form.composites.filter((x) => x !== id) });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={index == null ? t("newTitle") : t("editTitle")}
      onSubmit={submit}
      submitLabel={tRoot("common.save")}
      submitting={submitting}
      missing={missing}
      reason={duplicate ? t("duplicate") : null}
      blocked={duplicate}
    >
      <Field label={t("field.product")} htmlFor="kardex-monitor-product" required>
        <ProductoPicker id="kardex-monitor-product" value={form.productId} onChange={(id) => update({ productId: id })} soloFisicos />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t("field.name")} htmlFor="kardex-monitor-name" required>
          <Input
            id="kardex-monitor-name"
            value={form.name}
            onChange={(e) => update({ name: e.target.value })}
            onBlur={() => !form.slug && form.name && update({ slug: monitorSlug(form.name) })}
          />
        </Field>
        <Field label={t("field.slug")} htmlFor="kardex-monitor-slug" required hint={t("field.slugHint")}>
          <Input id="kardex-monitor-slug" value={form.slug} onChange={(e) => update({ slug: monitorSlug(e.target.value) })} className="font-mono" />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2 shadow-xs">
        <label htmlFor="kardex-monitor-any" className="text-sm">{t("anyComposite")}</label>
        <Switch id="kardex-monitor-any" checked={form.any} onCheckedChange={(v) => update({ any: v })} />
      </div>
      {!form.any && (
        <Field label={t("field.composites")} htmlFor="kardex-monitor-filter" required hint={t("field.compositesHint", { n: form.composites.length })}>
          <Input
            id="kardex-monitor-filter"
            value={form.filter}
            placeholder={t("field.search")}
            onChange={(e) => update({ filter: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          />
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
            {composites.state.kind === "loading" && <div className="h-8 animate-pulse rounded bg-muted" />}
            {composites.state.kind === "fail" && <p className="text-sm text-destructive">{composites.state.message}</p>}
            {composites.state.kind === "ok" && shown.length === 0 && <p className="text-sm text-muted-foreground">{t("noComposites")}</p>}
            {shown.map((p) => (
              <label key={p.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-muted/50">
                <Checkbox checked={form.composites.includes(p.id)} onCheckedChange={(v) => toggleComposite(p.id, v === true)} />
                <span>{p.name}</span>
                {p.sku && <span className="font-mono text-xs text-muted-foreground">{p.sku}</span>}
              </label>
            ))}
          </div>
        </Field>
      )}
    </FormDialog>
  );
}
