# Plan — Inventario consolidation, slice 1: Existencias with tabs

Spec: `docs/specs/inventario-consolidado.md`.

1. **Tab route (test first).** Add `INVENTORY_STOCK_TABS` (`/inventory/stock`:
   `stock, vials, live, kardex, adjustments`) to `lib/nav/tab-routes.ts` and `TAB_ROUTES`; tests in
   `lib/nav/tab-routes.test.ts` (default tab, tab segment, `screenPathOf`).
2. **Hide absorbed routes (test first).** Add `/inventory`, `/inventory/vials`, `/inventory/live-stock`,
   `/inventory/kardex`, `/inventory/adjustments` to `NOT_SURFACED_ROUTES`; test in
   `lib/nav/nav-groups.test.ts`.
3. **Move pages into components** (no behavior change):
   `stock/page.tsx` → `components/inventario/stock-view.tsx`, `vials/page.tsx` → `vials-view.tsx`,
   `kardex/page.tsx` → `daily-kardex-view.tsx`, `adjustments/page.tsx` → `adjustments-view.tsx`
   (inner switch `?tab=list` → `?view=list`). `live-stock-view.tsx` already exists.
4. **Tabbed screen.** `components/inventario/existencias-con-tabs.tsx` (like `facturacion-con-tabs.tsx`),
   `app/(app)/inventory/stock/layout.tsx`, and `TabPage` pages at `stock/`, `stock/vials`,
   `stock/live`, `stock/kardex`, `stock/adjustments`. Tab labels in `messages/{es,en}.json`.
5. **Remove** `app/(app)/inventory/{vials,live-stock,kardex,adjustments}` and the `/inventory` index
   (page + `inventario-index.tsx`).
6. **Redirects** in `next.config.ts`: `/inventory` → `/inventory/stock`, and each old route → its tab.
7. **Menu palette:** drop `/inventory` and `/inventory/vials` from `lib/nav-manifest.ts`.
8. **Verify:** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`; then click through
   every tab, an old URL and the sidebar in the browser.
