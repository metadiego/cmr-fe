"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";

import type { MissedAssignedSupervisionBasis } from "@/lib/api/callcenter-missed-assigned";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CallcenterRangePicker, type CallcenterRangeKind } from "./callcenter-range-picker";

// cmr-be #915, handoff-callcenter-perdidas-supervision.md §Pantalla: the dashboard's own filter bar.
// `CallcenterRangePicker` + `quickRange` are reused as-is from the main callcenter dashboard (same 4
// shortcuts the handoff asks for, plus "Último mes" and a custom range for free — no need to build a
// second range picker for the same 5 presets).

export type SupervisionOption = { id: string; name: string };

/** A labelled picker for several of the same kind of thing at once; nothing picked = everyone/every
 *  center. Same shape as `components/appointments-day/status-filter.tsx`'s checkbox-list pattern. */
export function MultiSelectFilter({
  label,
  anyLabel,
  options,
  picked,
  onChange,
}: {
  label: string;
  anyLabel: string;
  options: readonly SupervisionOption[];
  picked: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const summary =
    picked.length === 0
      ? anyLabel
      : picked.length === 1
        ? (options.find((o) => o.id === picked[0])?.name ?? picked[0])
        : `${picked.length}`;
  const toggle = (id: string, on: boolean) => onChange(on ? [...picked, id] : picked.filter((p) => p !== id));

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground">{label}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="w-32 min-w-28 justify-between font-normal xl:w-44">
            <span className="truncate">{summary}</span>
            <HugeiconsIcon icon={UnfoldMoreIcon} strokeWidth={2} className="size-4 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
          {options.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">{anyLabel}</p>}
          {options.map((o) => (
            <DropdownMenuCheckboxItem
              key={o.id}
              checked={picked.includes(o.id)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(on) => toggle(o.id, on)}
            >
              <span className="truncate">{o.name}</span>
            </DropdownMenuCheckboxItem>
          ))}
          {picked.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => onChange([])}>{anyLabel}</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function CallcenterSupervisionFilters({
  rangeKind,
  from,
  to,
  basis,
  staffIds,
  staffOptions,
  bookedCenterIds,
  centerOptions,
  onRangePick,
  onCustomFrom,
  onCustomTo,
  onBasis,
  onStaffIds,
  onBookedCenterIds,
  managerActions,
  exportAction,
}: {
  rangeKind: CallcenterRangeKind;
  from: string;
  to: string;
  basis: MissedAssignedSupervisionBasis;
  staffIds: readonly string[];
  staffOptions: readonly SupervisionOption[];
  bookedCenterIds: readonly string[];
  centerOptions: readonly SupervisionOption[];
  onRangePick: (kind: CallcenterRangeKind) => void;
  onCustomFrom: (v: string) => void;
  onCustomTo: (v: string) => void;
  onBasis: (basis: MissedAssignedSupervisionBasis) => void;
  onStaffIds: (ids: string[]) => void;
  onBookedCenterIds: (ids: string[]) => void;
  /** cmr-be #917: the "Reasignar sin tocar"/"Mover números" tools (manager only) — absent for anyone
   *  without `callcenter.missed.assign`'s redistribution actions (the caller decides, not this file). */
  managerActions?: React.ReactNode;
  exportAction: React.ReactNode;
}) {
  const t = useTranslations("callcenter.supervision");
  return (
    // Owner feedback (16-dic, handoff-perdidas-supervision-pantalla-completa.md): one compact row on
    // desktop, sticky under the dialog header; `flex-wrap` only kicks in on a genuinely narrow screen
    // once the controls above are shrunk to fit a laptop-width (1440px) row.
    <div className={cn("sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 bg-background py-2")}>
      <CallcenterRangePicker
        kind={rangeKind}
        customFrom={from}
        customTo={to}
        onPick={onRangePick}
        onCustomFrom={onCustomFrom}
        onCustomTo={onCustomTo}
        className="w-auto shrink-0 border-none bg-transparent p-0 shadow-none"
      />
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground">{t("basisLabel")}</span>
        <Select value={basis} onValueChange={(v) => onBasis(v as MissedAssignedSupervisionBasis)}>
          <SelectTrigger className="w-32 xl:w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="assigned">{t("basis.assigned")}</SelectItem>
            <SelectItem value="missed">{t("basis.missed")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <MultiSelectFilter label={t("staffFilterLabel")} anyLabel={t("any")} options={staffOptions} picked={staffIds} onChange={onStaffIds} />
      <MultiSelectFilter label={t("centerFilterLabel")} anyLabel={t("any")} options={centerOptions} picked={bookedCenterIds} onChange={onBookedCenterIds} />
      <div className="ml-auto flex items-center gap-2">
        {managerActions}
        {exportAction}
      </div>
    </div>
  );
}
