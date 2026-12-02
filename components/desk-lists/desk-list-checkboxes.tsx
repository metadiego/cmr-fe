"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { addToDeskList, removeFromDeskList } from "@/lib/api/desk-lists";
import { toastError } from "@/lib/api/errors";
import { useCan } from "@/hooks/use-can";
import type { DeskListView } from "@/hooks/use-desk-lists-today";
import { Checkbox } from "@/components/ui/checkbox";

// Patient header checkbox row (cmr-be #804 handoff §FE.2): same checkbox both adds (PUT) and removes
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
    <div className="flex flex-wrap items-center gap-3">
      {lists.map((l) => {
        const checked = optimistic[l.slug] ?? l.patientIds.includes(patientId);
        const label = tRoot.has(l.labelKey) ? tRoot(l.labelKey) : l.slug;
        return (
          <label key={l.slug} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Checkbox checked={checked} disabled={!writable || busySlug === l.slug} onCheckedChange={(v) => toggle(l.slug, !!v)} />
            {label}
          </label>
        );
      })}
    </div>
  );
}
