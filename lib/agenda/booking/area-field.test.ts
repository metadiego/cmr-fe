import { test } from "node:test";
import assert from "node:assert/strict";

import { areasPrefill } from "./area-field.ts";

test("areasPrefill: a known value (last booking, any source) prefills it", () => {
  assert.equal(areasPrefill(4), 4);
  assert.equal(areasPrefill(3), 3);
});

test("areasPrefill: no known value prefills nothing — never a default of 1", () => {
  assert.equal(areasPrefill(null), undefined);
  assert.equal(areasPrefill(undefined), undefined);
});
