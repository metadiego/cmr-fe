"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

import { addToDeskList, removeFromDeskList } from "@/lib/api/desk-lists";
import { toastError } from "@/lib/api/errors";
import { useCan } from "@/hooks/use-can";
import type { DeskListView } from "@/hooks/use-desk-lists-today";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Patient header toggles, same pill as «+ Prioridad» beside them: «+» = not on the list, filled with a
// check = on it (cmr-be #804 handoff §FE.2). The same button both adds (PUT) and removes
// (DELETE) — no separate "remove" action. Optimistic (flips before the next `today` refetch lands);
// reverts on a failed write. Shown read-only (disabled, not hidden) without `desk_lists.write`.
export function DeskListCheckboxes({
  patientId,
  centerId,
  lists,
  onChanged,
}: {
  patientId: string;
  centerId: string | undefined;
  lists: DeskListView[];
  onChanged: () => void;
}) {
  const tRoot = useTranslations();
  const { can } = useCan();
  const writable = can("desk_lists.write");
  const [busySlug, setBusySlug] = React.useState<string | null>(null);
  const [optimistic, setOptimistic] = React.useState<Record<string, boolean>>({});

  if (!centerId || lists.length === 0) return null;

  async function toggle(slug: string, next: boolean) {
    setOptimistic((o) => ({ ...o, [slug]: next }));
    setBusySlug(slug);
    try {
      if (next) await addToDeskList(slug, patientId, centerId!);
      else await removeFromDeskList(slug, patientId, centerId!);
      onChanged();
    } catch (err) {
      setOptimistic((o) => {
        const n = { ...o };
        delete n[slug];
        return n;
      });
      toastError(err, tRoot);
    } finally {
      setBusySlug(null);
    }
  }

  return (
    <>
      {lists.map((l) => {
        const checked = optimistic[l.slug] ?? l.patientIds.includes(patientId);
        const label = tRoot.has(l.labelKey) ? tRoot(l.labelKey) : l.slug;
        return (
          <Button
            key={l.slug}
            type="button"
            variant="outline"
            size="sm"
            role="checkbox"
            aria-checked={checked}
            disabled={!writable || busySlug === l.slug}
            onClick={() => toggle(l.slug, !checked)}
            className={cn("h-6 gap-1 rounded-full px-2 text-xs", checked && "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary")}
          >
            <HugeiconsIcon icon={checked ? Tick02Icon : Add01Icon} className="size-3" />
            {label}
          </Button>
        );
      })}
    </>
  );
}
