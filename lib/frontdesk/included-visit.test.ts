import { test } from "node:test";
import assert from "node:assert/strict";

import { includingVisit } from "./included-visit.ts";

const base = { patientId: "p1", serviceId: "nano", date: "2026-12-08", status: "pendiente" };

test("includingVisit: no session → null", () => {
  assert.equal(includingVisit(null, "laser", [base]), null);
});

test("includingVisit: no including service configured → null", () => {
  assert.equal(includingVisit(base, null, [base]), null);
});

test("includingVisit: finds a live (en_terapia) row of the including service, same patient/day", () => {
  const including = { patientId: "p1", serviceId: "laser", date: "2026-12-08", status: "en_terapia" };
  assert.deepEqual(includingVisit(base, "laser", [base, including]), including);
});

test("includingVisit: finds an attended (asistido) row of the including service", () => {
  const including = { patientId: "p1", serviceId: "laser", date: "2026-12-08", status: "asistido" };
  assert.deepEqual(includingVisit(base, "laser", [base, including]), including);
});

test("includingVisit: a cancelled row of the including service does not count", () => {
  const cancelled = { patientId: "p1", serviceId: "laser", date: "2026-12-08", status: "cancelada" };
  assert.equal(includingVisit(base, "laser", [base, cancelled]), null);
});

test("includingVisit: a different patient does not count", () => {
  const other = { patientId: "p2", serviceId: "laser", date: "2026-12-08", status: "asistido" };
  assert.equal(includingVisit(base, "laser", [base, other]), null);
});

test("includingVisit: a different day does not count", () => {
  const otherDay = { patientId: "p1", serviceId: "laser", date: "2026-12-07", status: "asistido" };
  assert.equal(includingVisit(base, "laser", [base, otherDay]), null);
});
