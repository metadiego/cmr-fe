import { test } from "node:test";
import assert from "node:assert/strict";

import { toServiceResourceLineBody } from "./service-line-body.ts";

test("a line read from GET keeps only the fields the PUT accepts", () => {
  const read = {
    id: "row", clinicId: "c", serviceId: "s", createdAt: "x", updatedAt: "y",
    resourceId: "r", minutes: 30, per: "session" as const, blocking: true,
    staffFunction: "technician", patientsPerStaff: 6,
  };
  assert.deepEqual(toServiceResourceLineBody(read), {
    resourceId: "r", minutes: 30, per: "session", blocking: true,
    staffFunction: "technician", patientsPerStaff: 6,
  });
});

test("a new line without seat or pps sends explicit nulls (inherit / one-to-one)", () => {
  const body = toServiceResourceLineBody({ resourceId: "r", minutes: 15 });
  assert.equal(body.staffFunction, null);
  assert.equal(body.patientsPerStaff, null);
});
