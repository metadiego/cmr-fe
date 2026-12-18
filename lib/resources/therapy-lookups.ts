import type { RecipeView, SpotPool } from "../api/availability-model.ts";

// What the therapy booking screens need from a center's availability setup, read from the recipe engine's
// own tables (GET /resources/recipes, GET /resources/spot-pools). They used to read it from the old
// resources list (GET /resources), which cmr-be removes with the old engine (Plan 4 Part 2).

/** Therapies whose active recipe counts minutes per area (the laser): only those show the areas field. */
export function perAreaServiceIds(views: readonly RecipeView[]): Set<string> {
  const ids = new Set<string>();
  for (const v of views) if (v.recipe?.active && v.recipe.per === "area") ids.add(v.serviceId);
  return ids;
}

/**
 * Spot pool names by id, retired pools included. A slot that does not fit names its pool by id
 * (`resourceId`): migrated pools kept their old resource id, so this works before and after Part 2.
 */
export function poolNamesById(pools: readonly SpotPool[]): Map<string, string> {
  return new Map(pools.map((p) => [p.id, p.name]));
}
