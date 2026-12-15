// Handoff areas-campo-visible-prellenado, owner 04-dic-2026 (replaces the cancelled
// areas-solo-para-legado: the field stays visible and editable for every per-area service — the BE
// decides what wins, cmr-be PR #839, what the client sends always wins). The only change from before
// is the field's initial value: the BE's last-known areas when there is one, else empty — never a
// default of 1. An untouched field sends nothing and the BE decides.
export function areasPrefill(known: number | null | undefined): number | undefined {
  return known ?? undefined;
}
