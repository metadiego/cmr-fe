import { apiFetch, oneCenterPath, tenantOf } from "./client";

// Setup of the new therapy availability model (cmr-be #909/#912, handoff
// docs/specs/therapy-availability-setup-handoff.md): a center's SPOT POOLS, the RECIPE of each therapy
// and the global «TOGETHER» rules. Every call names the screen's center as `centerIds`, so reads and
// writes land in the center picked on screen, not the session's.

export interface SpotPool {
  id: string;
  clinicId: string;
  name: string;
  spots: number;
  active: boolean;
}

export type RecipeStaff = "needs" | "nobody" | "undecided";
export type RecipePer = "session" | "area";

export interface RecipeNeed {
  /** The person must hold ALL these function slugs. Exactly one of `functions` / `staffId`. */
  functions: string[] | null;
  /** One named person (staff.id) who works in the center. */
  staffId: string | null;
  people: number;
  patientsPerPerson: number;
}

export interface Recipe {
  id: string;
  poolId: string | null;
  minutes: number;
  per: RecipePer;
  staff: RecipeStaff;
  active: boolean;
  needs: RecipeNeed[];
}

export type RecipeWarningCode = "whoAttendsNotDecided" | "nobodyCanDoIt" | "personNotScheduledHere";

export interface RecipeWarning {
  warning: RecipeWarningCode;
  labelKey: string;
  functions?: string[];
  staffId?: string;
}

export interface RecipeView {
  clinicId: string;
  serviceId: string;
  serviceSlug: string;
  /** null = the therapy has no recipe yet. */
  recipe: Recipe | null;
  warnings: RecipeWarning[];
}

export interface RecipeBody {
  poolId: string | null;
  minutes: number;
  per: RecipePer;
  staff: RecipeStaff;
  needs: { functions?: string[] | null; staffId?: string | null; people?: number; patientsPerPerson?: number }[];
  active?: boolean;
}

export interface TogetherRule {
  serviceSlug: string;
  with: string[];
  maxAtOnce: number | null;
}

export interface TogetherSaved extends TogetherRule {
  /** Partners that had no rule and got maxAtOnce = 2 in this save. */
  partnersGivenDefaultMax: string[];
}

// No center = the active one, as the old resources list read it.
const at = (path: string, centerId: string | undefined) => oneCenterPath(path, centerId);

export async function listSpotPools(centerId?: string): Promise<SpotPool[]> {
  return apiFetch<SpotPool[]>(await at(`/resources/spot-pools`, centerId), {}, tenantOf(centerId));
}

/** 409 `resources.spotPool.nameTaken`. */
export async function createSpotPool(body: { name: string; spots: number }, centerId: string): Promise<SpotPool> {
  return apiFetch<SpotPool>(
    await at(`/resources/spot-pools`, centerId),
    { method: "POST", body: JSON.stringify(body) },
    tenantOf(centerId),
  );
}

/** Only what is sent changes. `active: false` retires it (400 `resources.spotPool.inUse` with `services`). */
export async function updateSpotPool(
  id: string,
  body: { name?: string; spots?: number; active?: boolean },
  centerId: string,
): Promise<SpotPool> {
  return apiFetch<SpotPool>(
    await at(`/resources/spot-pools/${id}`, centerId),
    { method: "PUT", body: JSON.stringify(body) },
    tenantOf(centerId),
  );
}

/** One entry per active service of the center, with or without a recipe. */
export async function listRecipes(centerId?: string): Promise<RecipeView[]> {
  return apiFetch<RecipeView[]>(await at(`/resources/recipes`, centerId), {}, tenantOf(centerId));
}

/** Replaces the WHOLE recipe, needs included. 400 `RECIPE_INVALID` with `problems`. */
export async function putRecipe(serviceId: string, body: RecipeBody, centerId: string): Promise<RecipeView> {
  return apiFetch<RecipeView>(
    await at(`/resources/recipes/${serviceId}`, centerId),
    { method: "PUT", body: JSON.stringify(body) },
    tenantOf(centerId),
  );
}

/** Global rules (both centers); `centerIds` only checks the caller reads there. */
export async function listTogether(centerId: string): Promise<TogetherRule[]> {
  return apiFetch<TogetherRule[]>(await at(`/resources/together`, centerId), {}, tenantOf(centerId));
}

/**
 * Replaces every pair touching `serviceSlug` and its max (needs resources.together.config). Removing
 * pairs or the max answers 428 first: apiFetch asks the person and repeats with X-Confirm-Action.
 */
export function putTogether(serviceSlug: string, body: { with: string[]; maxAtOnce: number | null }, centerId: string): Promise<TogetherSaved> {
  return apiFetch<TogetherSaved>(
    `/resources/together/${encodeURIComponent(serviceSlug)}`,
    { method: "PUT", body: JSON.stringify(body) },
    tenantOf(centerId),
  );
}
