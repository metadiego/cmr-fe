// TDD del payload dirty-only para "Aplicar a todos los centros" (fix del review del PR #2).
// Correr: `npm test` (node --test --experimental-strip-types, sin dependencias nuevas).
import test from "node:test";
import assert from "node:assert/strict";
import { colorToSave, payloadBulkDirty, type BulkFormValues } from "./bulk-diff.ts";

const base: BulkFormValues = {
  nombre: "Intravenoso",
  color: "#3b82f6",
  orden: "5",
  grupoFacturacionId: "g-iv",
  productoId: "",
  requiereTecnico: false,
  requiereEnfermera: true,
  badge: true,
  oneVialPerPatient: false,
  startStep: "60",
  incluyeServicio: "",
};

test("sin cambios → payload vacío (no se aplana nada)", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base }), {});
});

test("solo el campo tocado viaja (cambiar color NO arrastra nombre/orden/grupo)", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, color: "#a1b2c3" }), {
    color: "#a1b2c3",
  });
});

test("limpiar el grupo envía null explícito (desanclar en el BE)", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, grupoFacturacionId: "" }), {
    billingGroupId: null,
  });
});

test("orden no numérico u orden vacío se OMITE (NOT NULL en el BE)", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, orden: "abc" }), {});
  assert.deepEqual(payloadBulkDirty(base, { ...base, orden: "" }), {});
  assert.deepEqual(payloadBulkDirty(base, { ...base, orden: "7" }), { sortOrder: 7 });
});

test("nombre vaciado NO viaja (no se puede borrar el nombre en bloque)", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, nombre: "  " }), {});
});

test("booleanos solo cuando cambian", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, requiereTecnico: true }), {
    requiresTechnician: true,
  });
});

test("oneVialPerPatient (BPC-157, cmr-be #903) viaja solo cuando cambia", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, oneVialPerPatient: true }), {
    oneVialPerPatient: true,
  });
  assert.deepEqual(payloadBulkDirty(base, { ...base }), {});
});

test("minutes between start times: travels when it changes, empty = null, same number = nothing", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, startStep: "5" }), { startStepMinutes: 5 });
  assert.deepEqual(payloadBulkDirty(base, { ...base, startStep: "" }), { startStepMinutes: null });
  assert.deepEqual(payloadBulkDirty(base, { ...base, startStep: "060" }), {});
});

test("included service: travels when it changes, empty = null", () => {
  assert.deepEqual(payloadBulkDirty(base, { ...base, incluyeServicio: "laser" }), { includesServiceSlug: "laser" });
  const withOne = { ...base, incluyeServicio: "laser" };
  assert.deepEqual(payloadBulkDirty(withOne, { ...withOne, incluyeServicio: "" }), { includesServiceSlug: null });
});

test("a service without a color keeps none unless another one is picked", () => {
  assert.equal(colorToSave(null, "#3b82f6", "#3b82f6"), undefined);
  assert.equal(colorToSave(null, "#3b82f6", "#ff0000"), "#ff0000");
  assert.equal(colorToSave("#3b82f6", "#3b82f6", "#3b82f6"), "#3b82f6");
});
