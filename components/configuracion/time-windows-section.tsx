"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { listSpotPools, type SpotPool } from "@/lib/api/availability-model";
import { getCenters, type Centro } from "@/lib/api/centers";
import {
  createTimeWindow,
  listTimeWindows,
  retireTimeWindow,
  updateTimeWindow,
  type TimeWindow,
} from "@/lib/api/time-windows";
import {
  DEFAULT_DAY,
  dayLineBlock,
  dayLineHours,
  halfHourOptions,
  timeWindowBody,
  timeWindowInvalid,
  timeWindowMissing,
  windowStations,
  type TimeWindowForm,
} from "@/lib/resources/time-windows";
import { missingFields } from "@/lib/forms/missing";
import { useResource } from "@/hooks/use-resource";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { FormSheet } from "@/components/kit/form-sheet";
import { Field } from "@/components/kit/field";
import { RequiredLegend } from "@/components/kit/required-mark";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useConfirm } from "@/components/kit/confirm-host";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

// «Franjas horarias» of a spot pool (cmr-be #861, handoff laser-time-window-rules-handoff.md): Bayamón's
// laser runs fewer rooms at lunch, caps the areas a patient may start with, and holds rooms for new
// patients. One pool at a time: the day line shows the windows at a glance (click = edit), the table
// lists them, and a side sheet creates/edits in plain words. Breaking a window warns at booking; whether
// it blocks is the center's call in the agenda rules. Editing needs resources.config.
//
// A window belongs to a spot pool: its `resourceId` is the pool's id (a migrated pool kept its old
// resource id; cmr-be Plan 4 Part 2 made the pool the only owner). With `pool` (the «Spot pools» tab)
// the section is fixed on that pool and shows no picker; without it, it picks among the active pools.
type WindowOwner = { id: string; name: string; capacity: number };
const ownerOf = (p: SpotPool): WindowOwner => ({ id: p.id, name: p.name, capacity: p.spots });

export function TimeWindowsSection({
  centroId,
  centerId,
  puedeEscribir,
  pool,
}: {
  centroId?: string;
  centerId: string;
  puedeEscribir: boolean;
  pool?: WindowOwner;
}) {
  const t = useTranslations("resources.timeWindows");
  const pools = useResource<SpotPool[]>(() => listSpotPools(centroId), [centroId]);
  const centers = useResource<Centro[]>(() => getCenters(1, 100), []);
  const rooms = React.useMemo(
    () => (pools.state.kind === "ok" ? pools.state.data.filter((p) => p.active).map(ownerOf) : []),
    [pools.state],
  );
  const [picked, setPicked] = React.useState<string | null>(null);
  // Opens on the pool that already has windows (Bayamón's laser rooms), else the first pool.
  const allWindows = useResource<TimeWindow[]>(() => listTimeWindows(null, false, centroId), [centroId]);
  const withWindows = allWindows.state.kind === "ok" ? new Set(allWindows.state.data.map((w) => w.resourceId)) : new Set<string>();
  const resource: WindowOwner | null =
    pool ??
    rooms.find((r) => r.id === picked) ?? rooms.find((r) => withWindows.has(r.id)) ?? rooms[0] ?? null;
  const [showRetired, setShowRetired] = React.useState(false);
  const windows = useResource<TimeWindow[]>(
    () => (resource ? listTimeWindows(resource.id, showRetired, centroId) : Promise.resolve([])),
    [resource?.id, showRetired, centroId],
  );
  const [editing, setEditing] = React.useState<TimeWindow | "new" | null>(null);
  const confirm = useConfirm();

  const center = centers.state.kind === "ok" ? centers.state.data.find((c) => c.id === centerId) : undefined;
  const day = {
    opensAt: (center as { opensAt?: string | null } | undefined)?.opensAt || DEFAULT_DAY.opensAt,
    closesAt: (center as { closesAt?: string | null } | undefined)?.closesAt || DEFAULT_DAY.closesAt,
  };

  const toggle = useSubmit(
    async (w: TimeWindow) => {
      if (w.active) await retireTimeWindow(w.id, centroId);
      else await updateTimeWindow(w.id, { active: true }, centroId);
    },
    { onSuccess: () => windows.refresh() },
  );
  async function retire(w: TimeWindow) {
    if (!(await confirm({ title: t("retireTitle", { name: w.name }), description: t("retireBody"), confirmLabel: t("retire"), destructive: true }))) return;
    await toggle.submit(w);
  }

  if (!pool && (pools.state.kind === "loading" || allWindows.state.kind === "loading")) return <LoadingPanel rows={3} />;
  if (!pool && pools.state.kind === "fail") return <ErrorState message={pools.state.message} />;
  if (!resource) return <EmptyState bare>{t("noResources")}</EmptyState>;

  const list = windows.state.kind === "ok" ? windows.state.data : [];
  const live = list.filter((w) => w.active);
  const daysText = (w: TimeWindow) => (w.weekdays == null || w.weekdays.length === 7 ? t("everyDay") : w.weekdays.map((d) => t(`day.${d}`)).join(" "));
  const stationsText = (w: TimeWindow) => {
    const s = windowStations(w.capacity, w.reservedForNewPatients, resource.capacity);
    return s.held > 0 ? t("stationsSplit", { therapy: s.therapy, held: s.held }) : String(s.total);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        {!pool && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tw-resource" className="text-xs font-medium text-muted-foreground">{t("resource")}</label>
            <Select value={resource.id} onValueChange={setPicked}>
              <SelectTrigger id="tw-resource" className="h-9 w-[260px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {rooms.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <span className="pb-2 text-sm text-muted-foreground tabular-nums">{t("resourceStations", { n: resource.capacity })}</span>
        <label className="ml-auto flex h-9 items-center gap-2 text-sm">
          <Switch checked={showRetired} onCheckedChange={setShowRetired} />
          {t("showRetired")}
        </label>
        {puedeEscribir && <Button size="sm" className="h-9" onClick={() => setEditing("new")}>{t("add")}</Button>}
      </div>

      <Panel title={t("dayLine", { from: day.opensAt, to: day.closesAt })} description={t("dayLineHint")}>
        <div className="px-5 pt-3 pb-5">
          <div className="relative h-14 rounded-lg border bg-muted/40">
            {live.map((w) => {
              const b = dayLineBlock(day.opensAt, day.closesAt, w.startsAt, w.endsAt);
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={!puedeEscribir}
                  onClick={() => setEditing(w)}
                  title={`${w.name} · ${w.startsAt}–${w.endsAt}`}
                  style={{ left: `${b.left}%`, width: `${b.width}%` }}
                  className="absolute inset-y-1 min-w-8 overflow-hidden rounded-md border border-info bg-info px-2 text-left text-xs text-info-foreground enabled:hover:brightness-95"
                >
                  <div className="truncate font-medium">{w.name}</div>
                  <div className="truncate tabular-nums">{w.startsAt}–{w.endsAt} · {stationsText(w)}</div>
                </button>
              );
            })}
          </div>
          <div className="relative mt-1 h-4 text-[11px] text-muted-foreground tabular-nums">
            {dayLineHours(day.opensAt, day.closesAt).map((h) => (
              <span key={h} className="absolute -translate-x-1/2" style={{ left: `${dayLineBlock(day.opensAt, day.closesAt, h, h).left}%` }}>{h}</span>
            ))}
          </div>
        </div>
      </Panel>

      <Panel title={t("listTitle", { resource: resource.name })}>
        {windows.state.kind === "loading" ? (
          <LoadingPanel rows={2} />
        ) : windows.state.kind === "fail" ? (
          <div className="p-5"><ErrorState message={windows.state.message} /></div>
        ) : list.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("col.name")}</Th>
                <Th>{t("col.days")}</Th>
                <Th>{t("col.hours")}</Th>
                <Th right>{t("col.stations")}</Th>
                <Th right>{t("col.maxAreas")}</Th>
                <Th right>{t("col.bookerCap")}</Th>
                <Th>{t("col.active")}</Th>
                {puedeEscribir && <Th><span className="sr-only">{t("col.actions")}</span></Th>}
              </>
            }
          >
            {list.map((w) => (
              <tr key={w.id} className={cn(!w.active && "text-muted-foreground")}>
                <Td className="font-medium">{w.name}</Td>
                <Td>{daysText(w)}</Td>
                <Td className="tabular-nums">{w.startsAt}–{w.endsAt}</Td>
                <Td className="text-right tabular-nums">{stationsText(w)}</Td>
                <Td className="text-right tabular-nums">{w.maxAreasPerPatient ?? <span className="text-muted-foreground">—</span>}</Td>
                <Td className="text-right tabular-nums">{w.limitedBookerCap ?? <span className="text-muted-foreground">—</span>}</Td>
                <Td>
                  <Switch
                    checked={w.active}
                    disabled={!puedeEscribir || toggle.submitting}
                    onCheckedChange={() => (w.active ? retire(w) : toggle.submit(w))}
                    aria-label={t("col.active")}
                  />
                </Td>
                {puedeEscribir && (
                  <Td className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={t("col.actions")} title={t("col.actions")}>
                          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(w)}>{t("edit")}</DropdownMenuItem>
                        {w.active && <DropdownMenuItem className="text-destructive" onSelect={() => retire(w)}>{t("retire")}</DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </Td>
                )}
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>

      {editing && (
        <TimeWindowSheet
          key={editing === "new" ? "new" : editing.id}
          record={editing === "new" ? null : editing}
          resource={resource}
          day={day}
          centroId={centroId}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); windows.refresh(); }}
        />
      )}
    </div>
  );
}

function TimeWindowSheet({
  record,
  resource,
  day,
  centroId,
  onClose,
  onSaved,
}: {
  record: TimeWindow | null;
  resource: WindowOwner;
  day: { opensAt: string; closesAt: string };
  centroId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("resources.timeWindows");
  const tRoot = useTranslations();
  const [form, setForm] = useDialogForm<TimeWindowForm>(
    () => ({
      name: record?.name ?? "",
      weekdays: record?.weekdays ?? [],
      startsAt: record?.startsAt ?? "",
      endsAt: record?.endsAt ?? "",
      capacity: record?.capacity != null ? String(record.capacity) : "",
      reserved: record && record.reservedForNewPatients > 0 ? String(record.reservedForNewPatients) : "",
      maxAreas: record?.maxAreasPerPatient != null ? String(record.maxAreasPerPatient) : "",
      bookerCap: record?.limitedBookerCap != null ? String(record.limitedBookerCap) : "",
    }),
    true,
    record?.id,
  );
  const hours = halfHourOptions(day.opensAt, day.closesAt);
  const labels = { name: t("f.name"), startsAt: t("f.startsAt"), endsAt: t("f.endsAt") } as const;
  const missing = missingFields(timeWindowMissing(form).map((k) => [labels[k], false] as const));
  const invalid = timeWindowInvalid(form, resource.capacity);
  const s = windowStations(form.capacity.trim() === "" ? null : Number(form.capacity) || 0, Number(form.reserved) || 0, resource.capacity);
  const toggleDay = (d: number) =>
    setForm({ weekdays: form.weekdays.includes(d) ? form.weekdays.filter((x) => x !== d) : [...form.weekdays, d] });

  const { submitting, submit } = useSubmit(
    () => {
      const body = timeWindowBody(form, resource.id);
      return record ? updateTimeWindow(record.id, body, centroId) : createTimeWindow(body, centroId);
    },
    { successMessage: record ? t("updated") : t("created"), onSuccess: onSaved },
  );

  const summary =
    missing.length === 0 && !invalid
      ? [
          t("summary.base", { from: form.startsAt, to: form.endsAt, total: s.total }),
          s.held > 0 ? t("summary.split", { therapy: s.therapy, held: s.held }) : null,
          form.maxAreas.trim() ? t("summary.maxAreas", { n: form.maxAreas }) : null,
          form.bookerCap.trim() ? t("summary.bookerCap", { n: form.bookerCap }) : null,
        ].filter(Boolean).join(" ")
      : null;

  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={record ? t("editTitle") : t("createTitle")}
      description={t("sheetHint")}
      onSubmit={() => submit()}
      submitting={submitting}
      missing={missing}
      reason={invalid ? tRoot(invalid) : null}
      blocked={invalid != null}
    >
      <RequiredLegend />
      <Field label={t("f.name")} htmlFor="tw-name" required>
        <Input id="tw-name" value={form.name} onChange={(e) => setForm({ name: e.target.value })} placeholder={t("f.namePlaceholder")} maxLength={80} />
      </Field>
      <Field label={t("f.days")} hint={t("f.daysHint")}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("f.days")}>
          {WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={form.weekdays.includes(d)}
              onClick={() => toggleDay(d)}
              className={cn(
                "h-8 min-w-10 rounded-md border px-2 text-sm",
                form.weekdays.includes(d) ? "border-primary bg-primary text-primary-foreground" : "bg-card shadow-xs hover:bg-muted",
              )}
            >
              {t(`day.${d}`)}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.startsAt")} htmlFor="tw-start" required>
          <Select value={form.startsAt} onValueChange={(v) => setForm({ startsAt: v })}>
            <SelectTrigger id="tw-start" className="h-9 w-full"><SelectValue placeholder="—" /></SelectTrigger>
            <SelectContent>{hours.slice(0, -1).map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label={t("f.endsAt")} htmlFor="tw-end" required>
          <Select value={form.endsAt} onValueChange={(v) => setForm({ endsAt: v })}>
            <SelectTrigger id="tw-end" className="h-9 w-full"><SelectValue placeholder="—" /></SelectTrigger>
            <SelectContent>{hours.slice(1).map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </div>
      <Field label={t("f.capacity")} htmlFor="tw-cap" hint={t("f.capacityHint", { n: resource.capacity })}>
        <Input id="tw-cap" value={form.capacity} onChange={(e) => setForm({ capacity: e.target.value })} inputMode="numeric" placeholder={String(resource.capacity)} className="w-28 tabular-nums" />
      </Field>
      <Field label={t("f.reserved")} htmlFor="tw-res" hint={t("f.reservedHint")}>
        <Input id="tw-res" value={form.reserved} onChange={(e) => setForm({ reserved: e.target.value })} inputMode="numeric" placeholder="0" className="w-28 tabular-nums" />
      </Field>
      <Field label={t("f.maxAreas")} htmlFor="tw-areas" hint={t("f.maxAreasHint")}>
        <Input id="tw-areas" value={form.maxAreas} onChange={(e) => setForm({ maxAreas: e.target.value })} inputMode="numeric" placeholder="—" className="w-28 tabular-nums" />
      </Field>
      <Field label={t("f.bookerCap")} htmlFor="tw-booker-cap" hint={t("f.bookerCapHint")}>
        <Input id="tw-booker-cap" value={form.bookerCap} onChange={(e) => setForm({ bookerCap: e.target.value })} inputMode="numeric" placeholder="—" className="w-28 tabular-nums" />
      </Field>
      {summary && <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">{summary}</p>}
    </FormSheet>
  );
}
