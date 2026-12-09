import { test } from "node:test";
import assert from "node:assert/strict";

import { isConsultationInvoice } from "./invoice-context.ts";

test("the BE's context decides; without it, an appointment means consultation", () => {
  assert.equal(isConsultationInvoice({ context: "consulta", appointmentId: "a" }), true);
  assert.equal(isConsultationInvoice({ context: "consulta", appointmentId: null }), true);
  assert.equal(isConsultationInvoice({ context: "general", appointmentId: "a" }), false);
  assert.equal(isConsultationInvoice({ appointmentId: "a" }), true);
  assert.equal(isConsultationInvoice({ appointmentId: null }), false);
});
