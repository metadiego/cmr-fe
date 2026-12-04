import { test } from "node:test";
import assert from "node:assert/strict";

import { areasPrefill, showsAreasInput } from "./area-field.ts";

test("showsAreasInput: hidden only when the package already has invoiced areas", () => {
  assert.equal(showsAreasInput("package"), false);
  assert.equal(showsAreasInput("last_visit"), true);
  assert.equal(showsAreasInput(null), true);
  assert.equal(showsAreasInput(undefined), true);
});

test("areasPrefill: an invoiced package hides the input and sends no areas", () => {
  assert.equal(areasPrefill("package", 4), undefined);
  assert.equal(areasPrefill("package", null), undefined);
});

test("areasPrefill: a legacy package with a known last-visit value prefills it", () => {
  assert.equal(areasPrefill("last_visit", 3), 3);
});

test("areasPrefill: no known value (legacy, first visit) prefills nothing — never a default of 1", () => {
  assert.equal(areasPrefill("last_visit", null), undefined);
  assert.equal(areasPrefill(null, null), undefined);
  assert.equal(areasPrefill(undefined, undefined), undefined);
});
