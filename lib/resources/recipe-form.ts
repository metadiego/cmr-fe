// Pure logic of the «Recipes» tab (therapy availability setup, handoff
// docs/specs/therapy-availability-setup-handoff.md §1.1 and §3): the editable form of one recipe, the
// PUT body, what is still empty, and the counts the BE would refuse as badCount. Tested in
// recipe-form.test.ts.

import type { Recipe, RecipeBody, RecipePer, RecipeStaff } from "../api/availability-model.ts";

export type NeedForm = {
  /** A need is a list of functions (all of them) OR one named person: never both. */
  kind: "functions" | "person";
  functions: string[];
  staffId: string;
  /** "" = 1 (the BE's default). */
  people: string;
  patientsPerPerson: string;
};

export type RecipeForm = {
  /** "" = takes no spot. */
  poolId: string;
  minutes: string;
  per: RecipePer;
  staff: RecipeStaff;
  needs: NeedForm[];
  active: boolean;
};

export const EMPTY_NEED: NeedForm = { kind: "functions", functions: [], staffId: "", people: "1", patientsPerPerson: "1" };

export function recipeToForm(r: Recipe | null): RecipeForm {
  if (!r) return { poolId: "", minutes: "", per: "session", staff: "undecided", needs: [], active: true };
  return {
    poolId: r.poolId ?? "",
    minutes: String(r.minutes),
    per: r.per,
    staff: r.staff,
    active: r.active,
    needs: r.needs.map((n) => ({
      kind: n.staffId ? "person" : "functions",
      functions: n.functions ?? [],
      staffId: n.staffId ?? "",
      people: String(n.people),
      patientsPerPerson: String(n.patientsPerPerson),
    })),
  };
}

/** The needs the form shows: none when nobody attends. */
const shownNeeds = (f: RecipeForm) => (f.staff === "nobody" ? [] : f.needs);
const count = (v: string) => (v.trim() === "" ? 1 : Number(v));

export function recipeBody(f: RecipeForm): RecipeBody {
  return {
    poolId: f.poolId || null,
    minutes: Number(f.minutes),
    per: f.per,
    staff: f.staff,
    active: f.active,
    needs: shownNeeds(f).map((n) => ({
      functions: n.kind === "functions" ? n.functions : null,
      staffId: n.kind === "person" ? n.staffId : null,
      people: count(n.people),
      patientsPerPerson: count(n.patientsPerPerson),
    })),
  };
}

export type RecipeMissing = "minutes" | "pool" | "needs" | "needTarget";

/** Required things still empty, in on-screen order (labels resolved by the caller). */
export function recipeMissing(f: RecipeForm): RecipeMissing[] {
  const out: RecipeMissing[] = [];
  if (f.minutes.trim() === "") out.push("minutes");
  if (f.staff === "nobody" && !f.poolId) out.push("pool");
  if (f.staff === "needs" && f.needs.length === 0) out.push("needs");
  const untargeted = shownNeeds(f).some((n) => (n.kind === "functions" ? n.functions.length === 0 : !n.staffId));
  if (untargeted) out.push("needTarget");
  return out;
}

const whole = (v: string) => /^\d+$/.test(v.trim());

/** Filled but refused by the BE's door: the problem name (resources.recipe.problem.<name>), else null. */
export function recipeInvalid(f: RecipeForm): "badCount" | null {
  if (f.minutes.trim() !== "" && !whole(f.minutes)) return "badCount";
  for (const n of shownNeeds(f)) {
    for (const v of [n.people, n.patientsPerPerson]) {
      if (v.trim() !== "" && (!whole(v) || Number(v) < 1)) return "badCount";
    }
  }
  return null;
}

/**
 * The `problems` of a RECIPE_INVALID / TOGETHER_INVALID error (`ApiError.data`, domain fields sit at
 * the top of the error object) as i18n keys `<prefix>.<problem>`, once each.
 */
export function problemKeys(data: Record<string, unknown> | undefined, prefix: string): string[] {
  const problems = data?.problems;
  if (!Array.isArray(problems)) return [];
  const out: string[] = [];
  for (const p of problems) {
    if (typeof p !== "string") continue;
    const key = `${prefix}.${p}`;
    if (!out.includes(key)) out.push(key);
  }
  return out;
}
