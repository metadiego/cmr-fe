import { test } from "node:test";
import assert from "node:assert/strict";

import type { Recipe, RecipeView, SpotPool } from "../api/availability-model.ts";
import { perAreaServiceIds, poolNamesById } from "./therapy-lookups.ts";

const recipe = (per: "session" | "area", active = true): Recipe => ({
  id: `r-${per}`,
  poolId: "p1",
  minutes: 10,
  per,
  staff: "nobody",
  active,
  needs: [],
});
const view = (serviceId: string, r: Recipe | null): RecipeView => ({
  clinicId: "c1",
  serviceId,
  serviceSlug: serviceId,
  recipe: r,
  warnings: [],
});

test("a therapy is «per area» when its active recipe counts per area", () => {
  const ids = perAreaServiceIds([view("laser", recipe("area")), view("vitc", recipe("session"))]);
  assert.deepEqual([...ids], ["laser"]);
});

test("no recipe, or an inactive one, is never «per area» (the engine does not read it)", () => {
  const ids = perAreaServiceIds([view("npt", null), view("old", recipe("area", false))]);
  assert.equal(ids.size, 0);
});

test("pool names by id, retired pools included (a refusal can still name an old one)", () => {
  const pools: SpotPool[] = [
    { id: "p1", clinicId: "c1", name: "Laser rooms", spots: 2, active: true },
    { id: "p2", clinicId: "c1", name: "Old chairs", spots: 4, active: false },
  ];
  const names = poolNamesById(pools);
  assert.equal(names.get("p1"), "Laser rooms");
  assert.equal(names.get("p2"), "Old chairs");
  assert.equal(names.get("missing"), undefined);
});
