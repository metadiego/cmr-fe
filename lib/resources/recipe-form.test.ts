import { test } from "node:test";
import assert from "node:assert/strict";

import {
  EMPTY_NEED,
  recipeBody,
  recipeInvalid,
  recipeMissing,
  recipeToForm,
  problemKeys,
  type RecipeForm,
} from "./recipe-form.ts";

const base: RecipeForm = { poolId: "p1", minutes: "30", per: "session", staff: "needs", needs: [], active: true };

test("no recipe yet starts undecided, active, no pool and no minutes", () => {
  assert.deepEqual(recipeToForm(null), { poolId: "", minutes: "", per: "session", staff: "undecided", needs: [], active: true });
});

test("a saved recipe fills the form; a need is by functions or by person", () => {
  const f = recipeToForm({
    id: "r",
    poolId: "p1",
    minutes: 10,
    per: "area",
    staff: "needs",
    active: true,
    needs: [
      { functions: ["technician"], staffId: null, people: 1, patientsPerPerson: 6 },
      { functions: null, staffId: "s1", people: 2, patientsPerPerson: 1 },
    ],
  });
  assert.equal(f.minutes, "10");
  assert.equal(f.per, "area");
  assert.deepEqual(f.needs, [
    { kind: "functions", functions: ["technician"], staffId: "", people: "1", patientsPerPerson: "6" },
    { kind: "person", functions: [], staffId: "s1", people: "2", patientsPerPerson: "1" },
  ]);
});

test("the body sends exactly one of functions / staffId per need, numbers as numbers, no pool as null", () => {
  const body = recipeBody({
    ...base,
    poolId: "",
    needs: [
      { kind: "functions", functions: ["nurse", "technician"], staffId: "s9", people: "1", patientsPerPerson: "2" },
      { kind: "person", functions: ["nurse"], staffId: "s1", people: "", patientsPerPerson: "" },
    ],
  });
  assert.deepEqual(body, {
    poolId: null,
    minutes: 30,
    per: "session",
    staff: "needs",
    active: true,
    needs: [
      { functions: ["nurse", "technician"], staffId: null, people: 1, patientsPerPerson: 2 },
      { functions: null, staffId: "s1", people: 1, patientsPerPerson: 1 },
    ],
  });
});

test("«nobody» always sends an empty needs list, whatever was typed before", () => {
  const body = recipeBody({ ...base, staff: "nobody", needs: [{ ...EMPTY_NEED, functions: ["nurse"] }] });
  assert.deepEqual(body.needs, []);
});

test("missing, in on-screen order: minutes, the pool for nobody, at least one need, each need's target", () => {
  const ok = { ...base, needs: [{ ...EMPTY_NEED, functions: ["nurse"] }] };
  assert.deepEqual(recipeMissing({ ...ok, minutes: "" }), ["minutes"]);
  assert.deepEqual(recipeMissing({ ...base, staff: "nobody", poolId: "" }), ["pool"]);
  assert.deepEqual(recipeMissing({ ...base, staff: "needs", needs: [] }), ["needs"]);
  assert.deepEqual(recipeMissing({ ...base, needs: [{ ...EMPTY_NEED }] }), ["needTarget"]);
  assert.deepEqual(recipeMissing({ ...base, needs: [{ ...EMPTY_NEED, kind: "person" }] }), ["needTarget"]);
  assert.deepEqual(recipeMissing({ ...base, needs: [{ ...EMPTY_NEED, functions: ["nurse"] }] }), []);
});

test("undecided needs nothing, but a need already listed must still name someone", () => {
  assert.deepEqual(recipeMissing({ ...base, staff: "undecided", needs: [] }), []);
  assert.deepEqual(recipeMissing({ ...base, staff: "undecided", needs: [{ ...EMPTY_NEED }] }), ["needTarget"]);
});

test("filled but invalid counts are the BE's badCount (whole numbers; minutes >= 0, counts >= 1)", () => {
  assert.equal(recipeInvalid({ ...base, minutes: "2.5" }), "badCount");
  assert.equal(recipeInvalid({ ...base, minutes: "-1" }), "badCount");
  assert.equal(recipeInvalid({ ...base, minutes: "0" }), null);
  const need = { ...EMPTY_NEED, functions: ["nurse"] };
  assert.equal(recipeInvalid({ ...base, needs: [{ ...need, people: "0" }] }), "badCount");
  assert.equal(recipeInvalid({ ...base, needs: [{ ...need, patientsPerPerson: "x" }] }), "badCount");
  assert.equal(recipeInvalid({ ...base, needs: [{ ...need, people: "" }] }), null);
});

test("a need the form hides (nobody) is not checked", () => {
  assert.equal(recipeInvalid({ ...base, staff: "nobody", needs: [{ ...EMPTY_NEED, people: "0" }] }), null);
  assert.deepEqual(recipeMissing({ ...base, staff: "nobody", needs: [{ ...EMPTY_NEED }] }), []);
});

test("an error's problems become i18n keys under the given prefix, once each, strings only", () => {
  const data = { problems: ["nobodyWithNeeds", "unknownFunction", "nobodyWithNeeds", 3] };
  assert.deepEqual(problemKeys(data, "resources.recipe.problem"), [
    "resources.recipe.problem.nobodyWithNeeds",
    "resources.recipe.problem.unknownFunction",
  ]);
  assert.deepEqual(problemKeys(undefined, "x"), []);
  assert.deepEqual(problemKeys({ problems: "nope" }, "x"), []);
});
