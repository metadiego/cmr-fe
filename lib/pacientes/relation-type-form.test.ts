import { test } from "node:test";
import assert from "node:assert/strict";

import { normalizeRelationSlug, relationTypeBody, relationTypeProblems } from "./relation-type-form.ts";

const draft = (p: Partial<{ slug: string; labelKey: string; inverseSlug: string; sortOrder: string }> = {}) => ({
  slug: "cousin",
  labelKey: "Primo",
  inverseSlug: "cousin",
  sortOrder: "",
  ...p,
});

test("normalizeRelationSlug lowercases, strips accents and joins words", () => {
  assert.equal(normalizeRelationSlug("  Tío Abuelo "), "tio_abuelo");
  assert.equal(normalizeRelationSlug("step-son!"), "step_son");
  assert.equal(normalizeRelationSlug(""), "");
});

test("relationTypeProblems flags a slug already in the catalog only on create", () => {
  assert.equal(relationTypeProblems(draft({ slug: "Child" }), ["child"], false).duplicateSlug, true);
  assert.equal(relationTypeProblems(draft({ slug: "child" }), ["child"], true).duplicateSlug, false);
  assert.equal(relationTypeProblems(draft(), ["child"], false).duplicateSlug, false);
});

test("relationTypeProblems wants a whole number as order, or nothing", () => {
  assert.equal(relationTypeProblems(draft({ sortOrder: "" }), [], false).badOrder, false);
  assert.equal(relationTypeProblems(draft({ sortOrder: "12" }), [], false).badOrder, false);
  assert.equal(relationTypeProblems(draft({ sortOrder: "1.5" }), [], false).badOrder, true);
  assert.equal(relationTypeProblems(draft({ sortOrder: "x" }), [], false).badOrder, true);
});

test("relationTypeBody sends the slug only on create and the order only when given", () => {
  assert.deepEqual(relationTypeBody(draft({ slug: "Tía", inverseSlug: "Sobrina", sortOrder: " 8 " }), false), {
    slug: "tia",
    labelKey: "Primo",
    inverseSlug: "sobrina",
    sortOrder: 8,
  });
  assert.deepEqual(relationTypeBody(draft({ labelKey: " Prima " }), true), { labelKey: "Prima", inverseSlug: "cousin" });
});
