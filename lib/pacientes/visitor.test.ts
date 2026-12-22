import { test } from "node:test";
import assert from "node:assert/strict";

import { visitorNotice } from "./visitor.ts";

test("visitorNotice: only for visitor === true, with «—» for missing parts", () => {
  assert.equal(visitorNotice(null), null);
  assert.equal(visitorNotice({ visitor: false, clinicName: "CMR Bayamón" }), null);
  assert.equal(visitorNotice({ clinicName: "CMR Bayamón" }), null);
  assert.deepEqual(visitorNotice({ visitor: true, clinicName: "CMR Bayamón", medicalRecordNumber: "57672" }), { clinicName: "CMR Bayamón", record: "57672" });
  assert.deepEqual(visitorNotice({ visitor: true, clinicName: null, medicalRecordNumber: "" }), { clinicName: "—", record: "—" });
});
