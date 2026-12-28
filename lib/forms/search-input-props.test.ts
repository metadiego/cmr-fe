import { test } from "node:test";
import assert from "node:assert/strict";

import { searchInputProps } from "./search-input-props.ts";

test("searchInputProps defaults autoComplete to off", () => {
  assert.equal(searchInputProps({ value: "x" }).autoComplete, "off");
});
test("searchInputProps keeps an explicit autoComplete", () => {
  assert.equal(searchInputProps({ value: "x", autoComplete: "name" }).autoComplete, "name");
});
test("searchInputProps passes every other prop through unchanged", () => {
  const props = searchInputProps({ value: "x", placeholder: "buscar" });
  assert.equal(props.value, "x");
  assert.equal(props.placeholder, "buscar");
});
