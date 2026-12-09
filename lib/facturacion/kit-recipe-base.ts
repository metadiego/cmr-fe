// Which recipe components a kit LINE actually carries — the same rule the BE applies when it builds
// the line's `contenido` (the receipt's «Incluye:»), so the «Personalizar kit» dialog and the paper
// can never disagree again (Caguas 001784, 9-dec-2026: an optional infiltration showed in the dialog
// while the invoice did not carry it).
//
// A component counts when it is active, not estimated, and either:
//   - not optional; or
//   - optional and included in this line: its componentId is in `optionalItemsIncluded`. When the
//     line never sealed a selection (`null`, older lines), the catalogue's `includedByDefault` decides,
//     which is what the BE seals when a line is added without asking for any optional.

export type RecipeComponent = {
  componentId: string;
  quantity?: number | string | null;
  active?: boolean | null;
  estimated?: boolean | null;
  optional?: boolean | null;
  includedByDefault?: boolean | null;
  incrementalPrice?: number | string | null;
};

function usable(c: RecipeComponent): boolean {
  return c.active !== false && !c.estimated;
}

function carried(c: RecipeComponent, included: readonly string[] | null | undefined): boolean {
  if (!c.optional) return true;
  return Array.isArray(included) ? included.includes(c.componentId) : !!c.includedByDefault;
}

/** The recipe components this kit line carries (active, not estimated, optionals only if included). */
export function kitLineBase<T extends RecipeComponent>(recipe: readonly T[], included: readonly string[] | null | undefined): T[] {
  return recipe.filter((c) => usable(c) && carried(c, included));
}

/** The optionals this line does NOT carry: what the dialog lists as «No incluido». */
export function kitLineNotIncluded<T extends RecipeComponent>(recipe: readonly T[], included: readonly string[] | null | undefined): T[] {
  return recipe.filter((c) => usable(c) && !carried(c, included));
}
