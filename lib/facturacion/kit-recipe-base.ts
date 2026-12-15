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

type SavedCustomization = { componentes?: { productId: string }[] } | null | undefined;

/** The component ids «Personalizar kit» lists for a line: its saved customization, else the recipe rule.
 *  Must equal the ids of the line's `content` (the receipt's «Incluye:»): see the 001784 test. */
export function kitLineComponentIds(
  line: { customization?: unknown; optionalItemsIncluded?: readonly string[] | null },
  recipe: readonly RecipeComponent[],
): string[] {
  const saved = (line.customization as SavedCustomization)?.componentes;
  if (Array.isArray(saved)) return saved.map((c) => c.productId);
  return kitLineBase(recipe, line.optionalItemsIncluded).map((c) => c.componentId);
}

/** True when the dialog holds changes not yet saved: closing would lose them. */
export function kitDialogDirty(s: { removed: Record<string, boolean>; qty: Record<string, string>; added: unknown[]; mult: Record<string, unknown> }): boolean {
  return s.added.length > 0 || Object.values(s.removed).some(Boolean) || Object.keys(s.qty).length > 0 || Object.keys(s.mult).length > 0;
}
