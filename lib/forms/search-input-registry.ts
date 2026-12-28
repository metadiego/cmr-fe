/**
 * Every file with an input that filters or looks up OUR OWN list — Chrome's saved form history
 * must never cover that list (handoff-autocomplete-off-buscadores.md, Bayamón, 28-dic-2026). Each
 * one must import SearchInput (components/kit/search-input.tsx) for that field instead of the raw
 * ui/Input. A closed registry, same idea as DESK_TOOLBAR_KEYS/TOOLBAR_COMPONENT_BY_KEY
 * (lib/patient-desk/desk-toolbar-registry.ts): it catches a regression in a listed file, not a
 * brand-new picker nobody added here — add the new file's path when you build one.
 */
export const SEARCH_INPUT_FILES = [
  "components/kit/list-toolbar.tsx", // the search box shared by every DataTable list screen
  "components/facturacion/invoice-add-item.tsx", // CatalogoCombobox — the reported bug
  "components/inventario/producto-picker.tsx",
  "components/citas/paciente-select.tsx",
  "components/clientes/patient-merge-dialog.tsx",
  "components/clientes/ficha-transferir-tratamiento.tsx",
  "components/desk-lists/desk-list-bookings-sheet.tsx",
  "components/facturacion/invoice-change-patient.tsx",
  "components/facturacion/venta-general.tsx",
  "components/patient-desk/patient-desk.tsx",
  "components/appointments-booking/type-list-panel.tsx",
  "components/appointments-booking/whos-calling-panel.tsx",
  "components/self-check-in/check-in-flow.tsx",
  "components/configuracion/recipes-section.tsx",
  "components/inventario/recetas-admin.tsx",
  "components/inventario/live-stock-view.tsx",
  "components/inventario/kardex-overview.tsx",
  "components/inventario/productos-admin.tsx",
  "components/precios/precios-admin.tsx",
] as const;
