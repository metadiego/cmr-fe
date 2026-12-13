import { test } from "node:test";
import assert from "node:assert/strict";

import { canSubmitIdentifierQuery, identifierQueryParam } from "./identifier-query.ts";

test("record identifier: enabled with 1+ non-space char, calls lookup with { record }", () => {
  assert.equal(canSubmitIdentifierQuery("record", ""), false);
  assert.equal(canSubmitIdentifierQuery("record", "16149"), true);
  assert.equal(canSubmitIdentifierQuery("record", "161 49"), false);
  assert.deepEqual(identifierQueryParam("record", " 16149 "), { record: "16149" });
});

test("phone identifier: needs 10 digits, calls lookup with { phone }, never { record }", () => {
  assert.equal(canSubmitIdentifierQuery("phone", "7870000"), false);
  assert.equal(canSubmitIdentifierQuery("phone", "7870000000"), true);
  assert.deepEqual(identifierQueryParam("phone", "7870000000"), { phone: "7870000000" });
});
