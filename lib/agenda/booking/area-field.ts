// Handoff areas-solo-para-legado, owner 04-dic-2026: laser areas are born at invoicing and live in
// the patient's package; a booking always takes them from there when the package has them. The
// areas field on a booking form exists only for legacy packages, which carry no invoiced areas.
// One shared piece so therapy-booking-form.tsx (via therapy-picker-list.tsx) and
// therapy-day-scheduler.tsx (via therapy-day-cards.tsx) apply the same rule, never screen by screen.
export type AreasSource = "package" | "last_visit" | null | undefined;

/** Whether the areas input renders at all for a per-area service: hidden only when the package
 * already carries invoiced areas — the engine ignores whatever the form sends in that case. */
export function showsAreasInput(source: AreasSource): boolean {
  return source !== "package";
}

/** What to seed the areas map with when a per-area service is first ticked: the BE's last-known
 * value when there is one (`last_visit`), otherwise nothing — never a default of 1. An untouched
 * field sends nothing and the BE decides. Always `undefined` when the package already has invoiced
 * areas: the field is hidden and nothing is ever sent for it. */
export function areasPrefill(source: AreasSource, known: number | null | undefined): number | undefined {
  if (source === "package") return undefined;
  return known ?? undefined;
}
