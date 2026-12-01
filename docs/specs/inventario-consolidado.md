# Inventario: fewer screens, tabs instead of sidebar items

Owner request (19-nov-2026): the Inventario group has 11 sidebar items over 17 routes, several of
which answer the same question. Consolidate them into ~5 tabbed screens. **FE only**: no endpoint,
schema or BE menu change.

## Why

Staff jump between screens that show the same stock from different angles (book stock, vials, scale
counts, daily kardex, adjustments), and some records are edited in two places (supplier
presentations). Fewer, fuller screens make "where do I go" obvious.

## Target

| Screen (sidebar item) | Route | Tabs (path segment) | Absorbs |
|---|---|---|---|
| Existencias | `/inventory/stock` | `stock` (default) · `vials` · `live` · `kardex` · `adjustments` | Viales, Balanzas, Kardex, Ajustes |
| Compras | `/inventory/receive-purchase` | default · `from-invoice` · `receipts` · `planning` | Recepción desde factura, Planificación |
| Transferencias | unchanged | — | — |
| Productos | `/inventory/products` | one supplier-presentation editor; recipe as a row action | Presentaciones de proveedor, Recetas |
| Precios | `/inventory/prices` | adds `packages` | Paquetes de venta |

The `/inventory` index page (a card grid that duplicates the sidebar) is removed.

## Approach (decided)

Reuse the app's **tabs-as-routes** pattern (`lib/nav/tab-routes.ts`, as in Facturación and Admin):

- The screen's `layout.tsx` renders the tabbed component; each tab's `page.tsx` is `TabPage` (null).
- The default tab is the screen's own route, so the sidebar link and bookmarks keep working.
- Old routes redirect to their tab (`next.config.ts` `redirects`, not permanent).
- Old routes go in `NOT_SURFACED_ROUTES` (`lib/nav/nav-groups.ts`) so a BE menu row pointing at them
  never reappears as a sidebar item. The BE rows stay; cleaning them is optional data work.
- Each moved page keeps its own header and content: it is moved into a component, not rewritten.
- A tab whose permission differs from its screen's is shown only with `useCan` (Compras' planning,
  Precios' packages). In the Existencias slice every tab needs `inventario.read`, like the screen.

Rejected: a single page with `?tab=` (the app moved away from it: tabs could not be linked) and
leaving the pages separate with only a shared nav bar (keeps the sidebar long).

## Slices (one PR each)

1. **Existencias** (this PR).
2. Compras.
3. Productos (one presentation editor; recipes as a row action).
4. Precios + Paquetes; Consumo de insumos placement (owner call: tab of Existencias vs Reportes).

## Slice 1 details

- Ajustes keeps its inner «Nuevo / Hechos» switch, moved from `?tab=list` to `?view=list` because
  `?tab=` is reserved for legacy tab links of the outer screen (`useTabRoute` rewrites it).
- The menu-editor palette (`lib/nav-manifest.ts`) stops offering `/inventory` and `/inventory/vials`.

## Non-goals

- No BE change; no change to what any screen shows or does.
- No redesign of a screen's content.
