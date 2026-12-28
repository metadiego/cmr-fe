/**
 * Every optional element of the patient-desk toolbar/header, in screen order — must match the
 * BE's registry exactly (cmr-be's `PATIENT_DESK_TOOLBAR_ITEMS`, src/modules/frontdesk/
 * patient-desk-toolbar.ts, captured 21-dic-2026 for cmr-be #943/handoff-desk-toolbar-visibility.md).
 * A center hides one as DATA (`patientDesk.toolbar.<key> = false`).
 */
export const DESK_TOOLBAR_KEYS = [
  "liveLocation",
  "freeDoctors",
  "nurseStatus",
  "technicianStatus",
  "selfCheckInQr",
  "deskLists",
  "noInvoiceChip",
  "bookMenu",
  "therapyQueueStrip",
  "unconfirmedMatches",
  "inRoomSummary",
] as const;

export type DeskToolbarKey = (typeof DESK_TOOLBAR_KEYS)[number];

/** Toolbar controls that are NOT configurable (cmr-be's `PATIENT_DESK_CORE_CONTROLS`): without
 * them the screen does not work, so no center can switch them off. */
export const DESK_CORE_CONTROLS = ["kindTabs", "activeFilterPills", "dayStepper", "search"] as const;

export type DeskCoreControl = (typeof DESK_CORE_CONTROLS)[number];

/**
 * JSX component name → the toolbar key it renders. Spans TWO files: patient-desk.tsx (the direct
 * elements) and patient-desk-toolbar-row.tsx (the icon row split out to stay under the repo's
 * 600-line CEILING when this registry's wiring was added, cmr-be #943) — the test below reads both.
 */
export const TOOLBAR_COMPONENT_BY_KEY: Record<string, DeskToolbarKey> = {
  LiveLocationWidget: "liveLocation",
  MedicosLibresWidget: "freeDoctors",
  NurseStatusButton: "nurseStatus",
  TechnicianStatusButton: "technicianStatus",
  SelfCheckInQrButton: "selfCheckInQr",
  DeskListBubble: "deskLists",
  NoInvoiceChip: "noInvoiceChip",
  BookMenu: "bookMenu",
  TherapyQueueStrip: "therapyQueueStrip",
  UnconfirmedMatches: "unconfirmedMatches",
  EnSalaSummary: "inRoomSummary",
};

/** Components that ARE one of the four non-configurable core controls. */
export const CORE_CONTROL_COMPONENT_BY_KEY: Record<string, DeskCoreControl> = {
  ActiveFilterPills: "activeFilterPills",
  DayStepper: "dayStepper",
  // The buscador itself: a SearchInput (autoComplete="off" by default, see
  // handoff-autocomplete-off-buscadores.md), not a dedicated component.
  SearchInput: "search",
  // The active kind tab (Todos/Servicios/Consulta) is built from raw <button>s, not its own
  // component; its sub-filter MENU is this dropdown, so it counts as part of kindTabs.
  ServiceFilterDropdown: "kindTabs",
};

/**
 * Structural/dialog/page-chrome components rendered by patient-desk.tsx that are neither a
 * toolbar element nor a core control — each reasoned, so a genuinely new element joining the
 * screen without anyone deciding what it is fails the test below instead of sliding in silently.
 */
export const EXCLUDED_COMPONENTS = [
  "PageContainer", // page chrome, not the desk itself
  "SectionBoundary", // an error boundary around the toolbar row, renders nothing of its own
  "PageHeader", // page chrome (renders nothing on this sidebar destination — see its call site)
  "EnTerapiaSinAsistirBanner", // a banner about OTHER days' overdue visits, not this day's toolbar
  "PatientListView", // the list/detail body, not the toolbar or header
  "TherapyBookingForm", // a booking dialog, opened BY the toolbar's BookMenu, not part of it
  "BoardAppointmentModal", // a booking dialog, same as above
  "DaySummaryDialog", // a drill-down dialog opened from the sub-filter menu
  "PatientDeskSkeleton", // the loading placeholder
  "CenterPicker", // shown only with no center picked yet, replaces the whole screen
  "PatientDeskToolbarRow", // the toolbar's OWN icon row — its contents are scanned separately
  "HugeiconsIcon", // a generic icon renderer, used all over the shell, not a toolbar element
] as const;

/**
 * Every JSX component tag opened in `source`. Distinguishes `<Foo` (an element) from `Bar<Foo>`
 * (a TS generic, e.g. `React.useState<PatientKind>`) by requiring the `<` not be glued to an
 * identifier character right before it — a JSX tag's `<` is always preceded by whitespace, `{`,
 * `(`, `>` or the start of the string; a generic's is always preceded by the identifier it closes.
 */
export function extractJsxComponents(source: string): string[] {
  const names = new Set<string>();
  const re = /(?<![A-Za-z0-9_])<([A-Z][A-Za-z0-9]*)(?=[\s/>])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) names.add(m[1]);
  return [...names];
}
