import { test } from "node:test";
import assert from "node:assert/strict";

import { staffWarningOfLine, type ConfigurationRow } from "./line-staff-warning.ts";

const NOBODY = { code: "RESOURCES_NOBODY_WITH_FUNCTION", labelKey: "resources.nobodyWithFunction" };
const NO_FUNCTION = { code: "RESOURCES_NO_FUNCTION_FOR_SERVICE", labelKey: "resources.noFunctionForService" };

const board: ConfigurationRow[] = [
  {
    serviceId: "laser",
    resources: [
      { resourceId: "room", staffRole: "tecnico", staffWarning: NOBODY },
      { resourceId: "chair", staffRole: null, staffWarning: null },
    ],
  },
  { serviceId: "npt", resources: [{ resourceId: "room", staffRole: null, staffWarning: NO_FUNCTION }] },
];

test("a saved line with a warning shows it", () => {
  assert.deepEqual(staffWarningOfLine(board, "laser", { resourceId: "room", staffRole: "tecnico" }), NOBODY);
  assert.deepEqual(staffWarningOfLine(board, "npt", { resourceId: "room", staffRole: null }), NO_FUNCTION);
});

test("a line without a warning, or of another service, shows nothing", () => {
  assert.equal(staffWarningOfLine(board, "laser", { resourceId: "chair", staffRole: null }), null);
  assert.equal(staffWarningOfLine(board, "other", { resourceId: "room", staffRole: "tecnico" }), null);
});

test("a line not saved yet, or whose role changed on screen, shows nothing (the warning is about the saved line)", () => {
  assert.equal(staffWarningOfLine(board, "laser", { resourceId: "machine", staffRole: "tecnico" }), null);
  assert.equal(staffWarningOfLine(board, "laser", { resourceId: "room", staffRole: "enfermera" }), null);
});

test("an empty role on screen equals a null role saved", () => {
  assert.deepEqual(staffWarningOfLine(board, "npt", { resourceId: "room", staffRole: "" }), NO_FUNCTION);
  assert.deepEqual(staffWarningOfLine(board, "npt", { resourceId: "room" }), NO_FUNCTION);
});

test("an old BE (no staffWarning field) shows nothing", () => {
  const old = [{ serviceId: "laser", resources: [{ resourceId: "room", staffRole: null }] }] as ConfigurationRow[];
  assert.equal(staffWarningOfLine(old, "laser", { resourceId: "room", staffRole: null }), null);
});
