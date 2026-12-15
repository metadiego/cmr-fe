import { test } from "node:test";
import assert from "node:assert/strict";

import { showCorregir } from "./edit-booking-visibility.ts";

test("showCorregir: a pending/waiting/in-therapy row offers it when the permission is held", () => {
  assert.equal(showCorregir(true, false, { status: "pendiente" }), true);
  assert.equal(showCorregir(true, false, { status: "presente" }), true);
  assert.equal(showCorregir(true, false, { status: "en_terapia" }), true);
});

test("showCorregir: an attended row never offers it, even with the permission", () => {
  assert.equal(showCorregir(true, false, { status: "asistido" }), false);
});

test("showCorregir: a cancelled row never offers it", () => {
  assert.equal(showCorregir(true, true, { status: "pendiente" }), false);
});

test("showCorregir: without the permission it is never offered", () => {
  assert.equal(showCorregir(false, false, { status: "pendiente" }), false);
});
