"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";

import {
  getDeskListsCatalog,
  createDeskList,
  updateDeskList,
  deleteDeskList,
  updateDeskListBookable,
  getBookableDeskLists,
  updateDeskListSurface,
  getDeskListsSurfaces,
  type DeskListCatalogItem,
} from "@/lib/api/desk-lists";
import { deskListIcon, deskListColorClass, DESK_LIST_ICON_KEYS, DESK_LIST_COLOR_KEYS } from "@/components/desk-lists/registry";
import { toastError } from "@/lib/api/errors";
import { missingFields } from "@/lib/forms/missing";
import { useResource } from "@/hooks/use-resource";
import { useConfirm } from "@/components/kit/confirm-host";
import { useCentroGate as useCenterGate } from "@/hooks/use-centro-gate";
import { ConfigGuard } from "@/components/configuracion/config-guard";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormSheet } from "@/components/kit/form-sheet";
import { Field } from "@/components/kit/field";
import { useSubmit } from "@/components/kit/use-submit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Catalog admin for desk lists (cmr-be #804, handoff .personal/handoff-listas-del-dia-farmacia.md):
// "En lista para farmacia" is the first, seeded list — this screen lets the business add more without
// a FE deploy. Same shape as configuration/priority-flags (same icon/color-key pattern, same "never a
// hard delete" rule): DELETE only deactivates (active: false), it never removes the row.
export default function DeskListsAdminPage() {
  const t = useTranslations("configuracion.deskLists");
  const tRoot = useTranslations();
  const gate = useCenterGate();
  const { state, reload } = useResource<DeskListCatalogItem[]>(() => getDeskListsCatalog(), []);
  // GET /desk-lists?all=true is global (verified live: it rejects a `centerIds` param) — whether a
  // list is bookable AT the active center comes from this separate, center-scoped call instead.
  const bookableRes = useResource<Set<string>>(
    () => (gate.centro ? getBookableDeskLists(gate.centro).then((items) => new Set(items.map((i) => i.slug))) : Promise.resolve(new Set<string>())),
    [gate.centro],
  );
  const bookableSlugs = bookableRes.state.kind === "ok" ? bookableRes.state.data : new Set<string>();
  // "Visible en Facturación" (cmr-be #822/#823): same shape of question as bookable above, for the
  // "billing" surface instead — a separate GET since a list can be on for one surface and off for another.
  const billingRes = useResource<Set<string>>(
    () => (gate.centro ? getDeskListsSurfaces("billing", gate.centro).then((items) => new Set(items.filter((i) => i.on).map((i) => i.slug))) : Promise.resolve(new Set<string>())),
    [gate.centro],
  );
  const billingSlugs = billingRes.state.kind === "ok" ? billingRes.state.data : new Set<string>();
  // "Visible en patient-desk" (cmr-be #824): a list with no row comes back on:true here (the BE applies the
  // default), unlike billing. Off = GET /desk-lists/today leaves it out in this center.
  const deskRes = useResource<Set<string>>(
    () => (gate.centro ? getDeskListsSurfaces("patient-desk", gate.centro).then((items) => new Set(items.filter((i) => i.on).map((i) => i.slug))) : Promise.resolve(new Set<string>())),
    [gate.centro],
  );
  const deskSlugs = deskRes.state.kind === "ok" ? deskRes.state.data : null;
  const centerName = gate.centros.find((c) => c.id === gate.centro)?.name ?? "—";
  const [editing, setEditing] = React.useState<DeskListCatalogItem | "new" | null>(null);

  return (
    <ConfigGuard permiso="desk_lists.manage">
      <PageContainer>
        <PageHeader
          title={t("title")}
          description={t("help")}
          actions={
            <Button size="sm" onClick={() => setEditing("new")}>
              <HugeiconsIcon icon={Add01Icon} className="size-4" />
              {t("new")}
            </Button>
          }
        />

        {/* Only the "Citable en este centro" switch needs a center — the catalog itself (icon, color,
            active) stays global, so the list below renders even without one picked. */}
        {gate.necesitaPicker && (
          <div className="flex flex-wrap gap-2">
            {gate.centros.map((c) => (
              <Button key={c.id} variant="outline" size="sm" onClick={() => gate.pick(c.id)}>
                {c.name}
              </Button>
            ))}
          </div>
        )}
        {state.kind === "loading" && <p className="text-sm text-muted-foreground">{tRoot("common.loading")}</p>}
        {state.kind === "fail" && <p className="text-sm text-destructive">{state.message}</p>}
        {state.kind === "ok" && state.data.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
        {state.kind === "ok" && state.data.length > 0 && (
          <div className="divide-y rounded-md border bg-card shadow-xs">
            {[...state.data]
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((l) => (
                <ListRow
                  key={l.id}
                  list={l}
                  center={gate.centro}
                  bookable={bookableSlugs.has(l.slug)}
                  billingVisible={billingSlugs.has(l.slug)}
                  deskVisible={deskSlugs ? deskSlugs.has(l.slug) : null}
                  centerName={centerName}
                  onEdit={() => setEditing(l)}
                  onChanged={() => {
                    reload();
                    bookableRes.refresh();
                    billingRes.refresh();
                    deskRes.refresh();
                  }}
                />
              ))}
          </div>
        )}

        {editing && (
          <ListFormSheet
            list={editing === "new" ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        )}
      </PageContainer>
    </ConfigGuard>
  );
}

function ListRow({
  list,
  center,
  bookable,
  billingVisible,
  deskVisible,
  centerName,
  onEdit,
  onChanged,
}: {
  list: DeskListCatalogItem;
  center: string | undefined;
  /** Is "Citar …" switched on for THIS list at the active center right now. */
  bookable: boolean;
  /** Is this list turned on for the "billing" surface (cmr-be #822) at the active center right now. */
  billingVisible: boolean;
  /** Is this list visible on patient-desk (cmr-be #824) at the active center; null while not known. */
  deskVisible: boolean | null;
  centerName: string;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("configuracion.deskLists");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const [busy, setBusy] = React.useState(false);
  const [bookableBusy, setBookableBusy] = React.useState(false);
  const [billingBusy, setBillingBusy] = React.useState(false);
  const [deskBusy, setDeskBusy] = React.useState(false);
  const label = tRoot.has(list.labelKey) ? tRoot(list.labelKey) : list.slug;

  async function toggleActive(v: boolean) {
    // Deactivating is the only "delete" this catalog has (handoff: DELETE "solo la desactiva") —
    // worth a confirm, since it stops the list from showing anywhere it's already in use.
    if (!v && !(await confirm({ title: t("deactivateConfirm", { label }) }))) return;
    setBusy(true);
    try {
      if (v) await updateDeskList(list.id, { active: true });
      else await deleteDeskList(list.id);
      toast.success(t("updated"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(false);
    }
  }

  async function toggleBookable(v: boolean) {
    if (!center) return;
    setBookableBusy(true);
    try {
      await updateDeskListBookable(list.slug, v, center);
      toast.success(t("updated"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBookableBusy(false);
    }
  }

  async function toggleBillingVisible(v: boolean) {
    if (!center) return;
    setBillingBusy(true);
    try {
      await updateDeskListSurface(list.slug, "billing", v, center);
      toast.success(t("updated"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBillingBusy(false);
    }
  }

  async function toggleDeskVisible(v: boolean) {
    if (!center) return;
    // Turning it off hides the list on patient-desk here and blocks adding patients or booking in it (409).
    if (!v && !(await confirm({ title: t("patientDeskOffConfirm", { label, center: centerName }), destructive: true }))) return;
    setDeskBusy(true);
    try {
      await updateDeskListSurface(list.slug, "patient-desk", v, center);
      toast.success(t("updated"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setDeskBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={"inline-flex size-8 shrink-0 items-center justify-center rounded-full border " + deskListColorClass(list.color)}>
        <HugeiconsIcon icon={deskListIcon(list.icon)} className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="truncate text-xs text-muted-foreground">{list.slug} · {list.labelKey}</p>
      </div>
      {/* cmr-be #805: only a list the catalog marked as a booking type offers "Citar …" — the switch
          turns it on/off for the ACTIVE center only, never globally. */}
      {list.bookingLabelKey && (
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title={t("bookableHint", { label })}>
          {t("bookable")}
          <Switch checked={bookable} disabled={bookableBusy || !center} onCheckedChange={toggleBookable} aria-label={t("bookable")} />
        </label>
      )}
      {/* cmr-be #822/#823: any active list can be shown on Facturación general's floating viewer,
          per center — independent of whether it's also bookable. */}
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title={t("billingVisibleHint", { label })}>
        {t("billingVisible")}
        <Switch checked={billingVisible} disabled={billingBusy || !center} onCheckedChange={toggleBillingVisible} aria-label={t("billingVisible")} />
      </label>
      {/* cmr-be #824: per center, whether patient-desk shows this list at all (checkbox, icon, filter bubble). */}
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title={t("patientDeskVisibleHint", { label })}>
        {t("patientDeskVisible")}
        <Switch checked={deskVisible ?? false} disabled={deskBusy || !center || deskVisible === null} onCheckedChange={toggleDeskVisible} aria-label={t("patientDeskVisible")} />
      </label>
      <Button variant="outline" size="sm" onClick={onEdit}>{t("edit")}</Button>
      <Switch checked={list.active} disabled={busy} onCheckedChange={toggleActive} aria-label={t("active")} />
    </div>
  );
}

function ListFormSheet({ list, onClose, onSaved }: { list: DeskListCatalogItem | null; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("configuracion.deskLists");
  const [slug, setSlug] = React.useState(list?.slug ?? "");
  const [labelKey, setLabelKey] = React.useState(list?.labelKey ?? "");
  const [bookingLabelKey, setBookingLabelKey] = React.useState(list?.bookingLabelKey ?? "");
  const [icon, setIcon] = React.useState(list?.icon ?? DESK_LIST_ICON_KEYS[0]);
  const [color, setColor] = React.useState(list?.color ?? DESK_LIST_COLOR_KEYS[0]);
  const [sortOrder, setSortOrder] = React.useState(String(list?.sortOrder ?? 0));

  const missing = missingFields([
    // The slug is fixed once created (the edit payload never sends it): only required on create.
    [t("slug"), !!list || !!slug.trim()],
    [t("labelKey"), !!labelKey.trim()],
  ]);

  const { submitting, submit } = useSubmit(
    async () => {
      const sort = Number(sortOrder) || 0;
      const bookingKey = bookingLabelKey.trim() || null;
      if (list) await updateDeskList(list.id, { labelKey, icon, color, sortOrder: sort, bookingLabelKey: bookingKey });
      else
        await createDeskList({
          slug: slug.trim(),
          labelKey: labelKey.trim(),
          icon,
          color,
          sortOrder: sort,
          active: true,
          bookingLabelKey: bookingKey,
        });
    },
    // No onError: useSubmit's own generic toastError already reads the BE's labelKey (handoff:
    // deskLists.notFound / deskLists.slugTaken), once those two keys exist in the catalog below.
    { successMessage: list ? t("updated") : t("created"), onSuccess: onSaved },
  );

  return (
    <FormSheet open onOpenChange={(v) => !v && onClose()} size="sm" title={list ? t("edit") : t("new")} missing={missing} submitting={submitting} onSubmit={() => submit()}>
      <Field label={t("slug")} htmlFor="dl-slug" hint={t("slugHint")} required={!list}>
        <Input id="dl-slug" aria-describedby="dl-slug-hint" value={slug} disabled={!!list} onChange={(e) => setSlug(e.target.value)} />
      </Field>

      <Field label={t("labelKey")} htmlFor="dl-labelkey" hint={t("labelKeyHint")} required>
        <Input id="dl-labelkey" aria-describedby="dl-labelkey-hint" value={labelKey} onChange={(e) => setLabelKey(e.target.value)} />
      </Field>

      <Field label={t("bookingLabelKey")} htmlFor="dl-booking-labelkey" hint={t("bookingLabelKeyHint")}>
        <Input id="dl-booking-labelkey" aria-describedby="dl-booking-labelkey-hint" value={bookingLabelKey} onChange={(e) => setBookingLabelKey(e.target.value)} />
      </Field>

      <Field label={t("icon")} htmlFor="dl-icon">
        <Select value={icon} onValueChange={setIcon}>
          <SelectTrigger id="dl-icon"><SelectValue /></SelectTrigger>
          <SelectContent>
            {DESK_LIST_ICON_KEYS.map((k) => (
              <SelectItem key={k} value={k}>{k}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label={t("color")} htmlFor="dl-color">
        <Select value={color} onValueChange={setColor}>
          <SelectTrigger id="dl-color"><SelectValue /></SelectTrigger>
          <SelectContent>
            {DESK_LIST_COLOR_KEYS.map((k) => (
              <SelectItem key={k} value={k}>{t(`colorName.${k}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label={t("sortOrder")} htmlFor="dl-sort">
        <Input id="dl-sort" type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
      </Field>
    </FormSheet>
  );
}
