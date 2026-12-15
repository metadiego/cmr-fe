"use client";

import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";

import type { DeskListView } from "@/hooks/use-desk-lists-today";
import type { DeskListToday } from "@/lib/api/desk-lists";
import { deskListIcon, deskListColorClass } from "@/components/desk-lists/registry";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** What the bubble actually needs — both `DeskListView` (patient-desk's filter) and the raw
 *  `DeskListToday` (the billing viewer, which has no filtered view of its own) satisfy this. */
export type DeskListPill = Pick<DeskListView | DeskListToday, "slug" | "labelKey" | "icon" | "color" | "count">;

// One icon+count bubble per active desk list (cmr-be #804) — purely a toggle, it never adds/removes
// anyone (that's the patient header's own checkbox). What `onToggle` DOES is the caller's: patient-desk
// filters its rows, the billing viewer (cmr-be #822) opens the list's side panel instead. Hidden at
// count 0, same as the self-check-in badge. Data-driven: the slug/label/icon/color all come from
// `list`, nothing hardcoded per list type.
export function DeskListBubble({
  list,
  active,
  onToggle,
}: {
  list: DeskListPill;
  active: boolean;
  onToggle: () => void;
}) {
  const tRoot = useTranslations();
  if (list.count === 0) return null;
  const label = tRoot.has(list.labelKey) ? tRoot(list.labelKey) : list.slug;
  return (
    <Tooltip content={label}>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={active}
        aria-label={label}
        className={cn(
          "relative inline-flex size-8 items-center justify-center rounded-md border shadow-xs",
          active ? "border-primary bg-primary/10" : "border-input bg-card hover:bg-muted/50",
        )}
      >
        <HugeiconsIcon icon={deskListIcon(list.icon)} className={cn("size-4", deskListColorClass(list.color))} />
        <span className="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
          {list.count}
        </span>
      </button>
    </Tooltip>
  );
}
