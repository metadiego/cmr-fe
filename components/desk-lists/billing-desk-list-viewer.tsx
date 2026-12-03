"use client";

import * as React from "react";

import { getDeskListsViewer, type DeskListToday } from "@/lib/api/desk-lists";
import { useResource } from "@/hooks/use-resource";
import { useCitaStream } from "@/hooks/use-cita-stream";
import { useCan } from "@/hooks/use-can";
import { getActiveCentro } from "@/lib/tenant";
import { DeskListBubble } from "@/components/desk-lists/desk-list-bubble";
import { DeskListViewerSheet } from "@/components/desk-lists/desk-list-viewer-sheet";

const SURFACE = "billing";

// "En lista para farmacia", visible from every Facturación general screen — listado, factura, facturar,
// devoluciones (cmr-be #822, handoff .personal/handoff-visor-farmacia-en-facturacion.md). Mounted once
// in app/(app)/billing/invoices/layout.tsx, which wraps all four. Hides entirely without
// desk_lists.read/frontdesk.read, without an active center, or when the viewer comes back empty (today
// Bayamón has nothing turned on there; Caguas may still read 0 patients).
export function BillingDeskListViewer() {
  const { can } = useCan();
  const allowed = can("desk_lists.read") || can("frontdesk.read");
  // The center switcher reloads the page on change (components/center-selector.tsx), so the active
  // center never changes under a mounted component — reading it in the initializer is safe: the viewer
  // stays hidden on the very first render either way (the list fetch below starts out empty), so there
  // is nothing for a server/client mismatch to show.
  const [centerId] = React.useState<string | null>(() => getActiveCentro());

  const res = useResource<DeskListToday[]>(
    () => (centerId && allowed ? getDeskListsViewer(SURFACE, centerId) : Promise.resolve([])),
    [centerId, allowed],
  );
  const lists = res.state.kind === "ok" ? res.state.data : [];
  useCitaStream({
    centroId: centerId,
    entidad: "desk-list",
    enabled: !!centerId && allowed,
    onInvalidate: res.refresh,
  });
  const [open, setOpen] = React.useState<string | null>(null);
  const openList = lists.find((l) => l.slug === open) ?? null;

  if (!allowed || !centerId || lists.length === 0) return null;

  return (
    <>
      <div className="fixed right-6 top-20 z-30 flex flex-col items-end gap-2">
        {lists.map((l) => (
          <DeskListBubble key={l.slug} list={l} active={false} onToggle={() => setOpen(l.slug)} />
        ))}
      </div>
      {openList && (
        <DeskListViewerSheet list={openList} centerId={centerId} onClose={() => setOpen(null)} onChanged={res.refresh} />
      )}
    </>
  );
}
