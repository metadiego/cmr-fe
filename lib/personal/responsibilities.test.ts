import { test } from "node:test";
import assert from "node:assert/strict";

import {
  functionWordLabel,
  functionWordOptions,
  normalizeResponsibilities,
  showsConsultaPreferences,
  showsSpecialty,
} from "./responsibilities.ts";

test("normalizeResponsibilities merges cc_operator into operadora and drops duplicates", () => {
  assert.deepEqual(normalizeResponsibilities(["cc_operator", "operadora", "cajero"]), ["operadora", "cajero"]);
  assert.deepEqual(normalizeResponsibilities(["cc_operator"]), ["operadora"]);
  assert.deepEqual(normalizeResponsibilities(null), []);
  assert.deepEqual(normalizeResponsibilities([" tecnico ", ""]), ["tecnico"]);
});

test("functionWordOptions: the task functions, then any saved word they do not cover, once", () => {
  const tasks = ["doctor", "nurse", "technician", "front_desk", "cashier", "operator", "billing", "accounting", "manager"];
  assert.deepEqual(functionWordOptions([]), tasks);
  assert.deepEqual(functionWordOptions(null), tasks);
  assert.deepEqual(functionWordOptions(["nurse"]), tasks, "a saved function is already offered");
  assert.deepEqual(functionWordOptions(["enfermera", "cc_operator", "operadora"]), [...tasks, "enfermera", "operadora"]);
});

test("functionWordLabel: function label, then the old capability or job-title label, then the word", () => {
  const dict: Record<string, string> = {
    "functions.nurse": "Enfermera",
    "capacidades.tecnico": "Técnico",
    "personal.cargo.cajero": "Cajero",
  };
  const t = Object.assign((k: string) => dict[k], { has: (k: string) => k in dict });
  assert.equal(functionWordLabel("nurse", t), "Enfermera");
  assert.equal(functionWordLabel("tecnico", t), "Técnico");
  assert.equal(functionWordLabel("cajero", t), "Cajero");
  assert.equal(functionWordLabel("service-laser", t), "service-laser");
});

test("showsSpecialty only for doctors (the doctor function), or when already filled", () => {
  assert.equal(showsSpecialty(true, null), true);
  assert.equal(showsSpecialty(false, ""), false);
  assert.equal(showsSpecialty(false, null), false);
  assert.equal(showsSpecialty(false, "Dermatología"), true);
});

test("showsConsultaPreferences for front desk (the front_desk function), or when a preference is set", () => {
  assert.equal(showsConsultaPreferences(true, {}), true);
  assert.equal(showsConsultaPreferences(false, {}), false);
  assert.equal(showsConsultaPreferences(false, { consultationBoardInitialTab: "presente" }), true);
  assert.equal(showsConsultaPreferences(false, { frontdeskStartsOnConsultation: true }), true);
  assert.equal(showsConsultaPreferences(false, { frontdeskStartsOnConsultation: false, consultationBoardInitialTab: null }), false);
});
