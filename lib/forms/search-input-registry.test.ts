import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { SEARCH_INPUT_FILES } from "./search-input-registry.ts";

test("every registered file still exists", () => {
  const missing = SEARCH_INPUT_FILES.filter((f) => !existsSync(f));
  assert.deepEqual(missing, [], "Moved or renamed: update the path in lib/forms/search-input-registry.ts");
});

test("every registered file still imports SearchInput (otherwise Chrome's history can cover its list again)", () => {
  const regressed = SEARCH_INPUT_FILES.filter(
    (f) => existsSync(f) && !/from\s+["']@\/components\/kit\/search-input["']/.test(readFileSync(f, "utf8")),
  );
  assert.deepEqual(regressed, [], "Lost the SearchInput import: " + regressed.join(", "));
});

test("the registry has no duplicates", () => {
  assert.equal(new Set(SEARCH_INPUT_FILES).size, SEARCH_INPUT_FILES.length);
});
