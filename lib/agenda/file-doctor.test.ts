import { test } from "node:test";
import assert from "node:assert/strict";

import { fileDoctorChoice } from "./file-doctor.ts";

test("file doctor: preselected when among the options (another center's included)", () => {
  assert.deepEqual(fileDoctorChoice({ doctorId: "d1", doctorName: "Ana" }, ["d0", "d1"]), { preselect: "d1", notListed: null });
});

test("file doctor: inactive / not listed → empty field, and the hint names them (15354 → Juan Pagan)", () => {
  assert.deepEqual(fileDoctorChoice({ doctorId: "pagan", doctorName: "Juan Pagan" }, ["d1"]), { preselect: "", notListed: "Juan Pagan" });
});

test("file doctor: no doctor on the file, or no patient → nothing to preselect or say", () => {
  assert.deepEqual(fileDoctorChoice({ doctorId: null }, ["d1"]), { preselect: "", notListed: null });
  assert.deepEqual(fileDoctorChoice(null, ["d1"]), { preselect: "", notListed: null });
});
