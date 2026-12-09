import { test } from "node:test";
import assert from "node:assert/strict";

import { staffWarningOfLine, type ConfigurationRow } from "./line-staff-warning.ts";

const NOBODY = { code: "RESOURCES_NOBODY_WITH_FUNCTION", labelKey: "resources.nobodyWithFunction" };
const NO_FUNCTION = { code: "RESOURCES_NO_FUNCTION_FOR_SERVICE", labelKey: "resources.noFunctionForService" };

const board: ConfigurationRow[] = [
  {
    serviceId: "laser",
    resources: [
      { resourceId: "room", staffFunction: "technician", staffWarning: NOBODY },
      { resourceId: "chair", staffFunction: null, staffWarning: null },
    ],
  },
  { serviceId: "npt", resources: [{ resourceId: "room", staffFunction: null, staffWarning: NO_FUNCTION }] },
];

test("a saved line with a warning shows it", () => {
  assert.deepEqual(staffWarningOfLine(board, "laser", { resourceId: "room", staffFunction: "technician" }), NOBODY);
  assert.deepEqual(staffWarningOfLine(board, "npt", { resourceId: "room", staffFunction: null }), NO_FUNCTION);
});

test("a line without a warning, or of another service, shows nothing", () => {
  assert.equal(staffWarningOfLine(board, "laser", { resourceId: "chair", staffFunction: null }), null);
  assert.equal(staffWarningOfLine(board, "other", { resourceId: "room", staffFunction: "technician" }), null);
});

test("a line not saved yet, or whose function changed on screen, shows nothing (the warning is about the saved line)", () => {
  assert.equal(staffWarningOfLine(board, "laser", { resourceId: "machine", staffFunction: "technician" }), null);
  assert.equal(staffWarningOfLine(board, "laser", { resourceId: "room", staffFunction: "nurse" }), null);
});

test("an empty function on screen equals a null function saved", () => {
  assert.deepEqual(staffWarningOfLine(board, "npt", { resourceId: "room", staffFunction: "" }), NO_FUNCTION);
  assert.deepEqual(staffWarningOfLine(board, "npt", { resourceId: "room" }), NO_FUNCTION);
});

test("an old BE (no staffWarning field) shows nothing", () => {
  const old = [{ serviceId: "laser", resources: [{ resourceId: "room", staffFunction: null }] }] as ConfigurationRow[];
  assert.equal(staffWarningOfLine(old, "laser", { resourceId: "room", staffFunction: null }), null);
});
