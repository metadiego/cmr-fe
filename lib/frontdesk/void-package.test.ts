import { test } from "node:test";
import assert from "node:assert/strict";

import { canVoidPackage, voidReason } from "./void-package.ts";

test("canVoidPackage: only a package nobody used, with an id", () => {
  assert.equal(canVoidPackage({ id: "p", totalSessions: 4, deliveredSessions: 0, pendiente: 4 }), true);
  assert.equal(canVoidPackage({ id: "p", totalSessions: 4, deliveredSessions: 1, pendiente: 3 }), false);
  // refunded or transferred sessions show as pending below the total
  assert.equal(canVoidPackage({ id: "p", totalSessions: 4, deliveredSessions: 0, pendiente: 2 }), false);
  assert.equal(canVoidPackage({ totalSessions: 4, deliveredSessions: 0, pendiente: 4 }), false);
  assert.equal(canVoidPackage({ id: "p", total: 2, entregadas: 0 }), true);
  assert.equal(canVoidPackage({ id: "p", totalSessions: 0, pendiente: 0 }), false);
});

test("voidReason: trimmed, at least 3 characters", () => {
  assert.equal(voidReason("  ab "), null);
  assert.equal(voidReason(" hoja mal "), "hoja mal");
});
