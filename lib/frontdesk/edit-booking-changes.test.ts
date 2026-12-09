import { test } from "node:test";
import assert from "node:assert/strict";

import { editBookingChanges } from "./edit-booking-changes.ts";

const fields = [
  { column: "fd_areas", value: 2 },
  { column: "fd_dosis", value: "prod-a" },
];

test("editBookingChanges: an untouched field never enters `values`", () => {
  assert.deepEqual(editBookingChanges(fields, {}), {});
});

test("editBookingChanges: touched but equal to the GET value is not a change", () => {
  assert.deepEqual(editBookingChanges(fields, { fd_areas: 2 }), {});
});

test("editBookingChanges: only the columns that actually changed are sent", () => {
  assert.deepEqual(editBookingChanges(fields, { fd_areas: 3, fd_dosis: "prod-a" }), { fd_areas: 3 });
});

test("editBookingChanges: clearing a field to null is itself a change", () => {
  assert.deepEqual(editBookingChanges(fields, { fd_dosis: null }), { fd_dosis: null });
});
