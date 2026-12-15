"use client";

import { getBookableDeskLists, type DeskListBookableItem } from "@/lib/api/desk-lists";
import { useResource } from "@/hooks/use-resource";

// Drives the «Citar» menu's data-driven entries (cmr-be #805, handoff
// .personal/handoff-citas-de-farmacia.md): whatever this returns for the center is what the menu
// offers — an empty list (e.g. Bayamón today) adds nothing, "farmacia" is never hardcoded here.
export function useBookableDeskLists(centerId: string | undefined): { items: DeskListBookableItem[]; refresh: () => void } {
  const res = useResource<DeskListBookableItem[]>(
    () => (centerId ? getBookableDeskLists(centerId) : Promise.resolve([])),
    [centerId],
  );
  return { items: res.state.kind === "ok" ? res.state.data : [], refresh: res.refresh };
}
