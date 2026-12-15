import { test } from "node:test";
import assert from "node:assert/strict";

import { currentPatientVial } from "./patient-vial.ts";

test("currentPatientVial: picks the most recently opened, status !== descartado", () => {
  const vials = [
    { id: "old", patientId: "p1", status: "descartado" as const, openedAt: "2026-11-01T00:00:00Z" },
    { id: "exhausted", patientId: "p1", status: "agotado" as const, openedAt: "2026-11-10T00:00:00Z" },
    { id: "newer", patientId: "p1", status: "agotado" as const, openedAt: "2026-12-01T00:00:00Z" },
    { id: "other-patient", patientId: "p2", status: "abierto" as const, openedAt: "2026-12-10T00:00:00Z" },
  ];
  assert.equal(currentPatientVial(vials, "p1")?.id, "newer");
});

test("currentPatientVial: no vial yet (none, or only discarded ones) is null", () => {
  assert.equal(currentPatientVial([], "p1"), null);
  assert.equal(
    currentPatientVial(
      [{ id: "old", patientId: "p1", status: "descartado" as const, openedAt: "2026-11-01T00:00:00Z" }],
      "p1",
    ),
    null,
  );
});
