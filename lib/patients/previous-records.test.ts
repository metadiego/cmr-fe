import { test } from "node:test";
import assert from "node:assert/strict";

import { previousRecordsOf, recordHeldNotice } from "./previous-records.ts";

test("previousRecordsOf: either record key, empty rows dropped, absent = none", () => {
  assert.deepEqual(previousRecordsOf({}), []);
  assert.deepEqual(
    previousRecordsOf({ previousRecords: [{ record: "57672", reason: "center_transfer", at: "2026-12-22T10:00:00Z" }, { medicalRecordNumber: "100", reason: null }, { reason: "x" }] }),
    [
      { record: "57672", reason: "center_transfer", at: "2026-12-22T10:00:00Z" },
      { record: "100", reason: null, at: null },
    ],
  );
});

test("recordHeldNotice: only when held, new number from either key", () => {
  assert.equal(recordHeldNotice({ medicalRecordNumber: "57672", recordHeld: null }), null);
  assert.equal(recordHeldNotice({ medicalRecordNumber: "57672", recordHeld: { count: 0 } }), null);
  assert.deepEqual(recordHeldNotice({ medicalRecordNumber: "90001", originalRecord: "57672", recordHeld: { count: 1 } }), { newRecord: "90001", originalRecord: "57672" });
  assert.deepEqual(recordHeldNotice({ record: "90001", recordHeld: { count: 2 } }), { newRecord: "90001", originalRecord: "—" });
});
