import { test } from "node:test";
import assert from "node:assert/strict";

import { ApiError } from "../api/types.ts";
import { CONFIRMATION_DECLINED } from "../api/confirm-action.ts";
import {
  bookedPatientId,
  buildPatientTransfer,
  classifyRetryError,
  isScheduleConflict,
  mergeConflictBlocking,
  mergeUnavailable,
  needsPastReportAccept,
  parseTransferPreview,
  transferBlock,
  transferMissing,
  transferPreviewOf,
  transferWarnings,
  type TransferPreview,
} from "./patient-transfer.ts";

const pastReports = (changes: boolean) => ({
  sharedDays: 1,
  sharedMonths: ["2026-09"],
  sharedYears: [2026],
  firstDuplicate: "2026-09-01",
  firstTarget: "2026-09-02",
  changesNewVsFollowUp: false,
  changesPastPatientCounts: changes,
});

// The body exactly as the handoff documents it (`record`, not `medicalRecordNumber`).
const body = {
  code: "PATIENT_IN_OTHER_CENTER",
  labelKey: "appointments.patientInOtherCenter",
  message: "…",
  patient: { id: "p-1", name: "PEREZ DE, OLALDE FABIOLA", record: "1234", centerId: "bay", centerName: "CMR Bayamon" },
  destination: { centerId: "cag", centerName: "CMR Caguas" },
  matches: [
    { id: "m-name", name: "PEREZ, FABIOLA", record: null, birthDate: null, phone: null, strength: "name", merge: null },
    {
      id: "m-strong",
      name: "PEREZ DE OLALDE, FABIOLA",
      record: "5678",
      birthDate: "1980-03-12",
      phone: "787-555-0101",
      strength: "strong",
      merge: { moves: [], blocking: [], pastReports: pastReports(true) },
    },
  ],
  pendingTherapies: [{ packageId: "pk-1", productName: "Paquete Laser", pending: 4 }],
  liveAppointmentsInOrigin: [{ id: "a-1", date: "2026-12-02", time: "10:00", status: "programada", typeName: "Seguimiento" }],
  canConfirm: { move: true, merge: true },
};
const preview = parseTransferPreview(body)!;

test("parse: reads the full body, strong matches first", () => {
  assert.equal(preview.patient.record, "1234");
  assert.equal(preview.patient.centerName, "CMR Bayamon");
  assert.equal(preview.destination.centerName, "CMR Caguas");
  assert.deepEqual(preview.matches.map((m) => m.id), ["m-strong", "m-name"]);
  assert.equal(preview.matches[0].merge?.pastReports?.changesPastPatientCounts, true);
  assert.equal(preview.matches[1].merge, null);
  assert.equal(preview.pendingTherapies[0].pending, 4);
  assert.equal(preview.liveAppointmentsInOrigin[0].typeName, "Seguimiento");
  assert.deepEqual(preview.canConfirm, { move: true, merge: true });
});

test("parse: missing arrays become empty, missing canConfirm is false", () => {
  const p = parseTransferPreview({ patient: { id: "p" }, destination: { centerId: "c" } })!;
  assert.deepEqual(p.matches, []);
  assert.deepEqual(p.pendingTherapies, []);
  assert.deepEqual(p.liveAppointmentsInOrigin, []);
  assert.deepEqual(p.canConfirm, { move: false, merge: false });
  assert.equal(p.patient.record, null);
});

test("parse: merge without pastReports or blocking is defensive", () => {
  const p = parseTransferPreview({ ...body, matches: [{ id: "m", strength: "strong", merge: {} }] })!;
  assert.deepEqual(p.matches[0].merge, { moves: [], blocking: [], pastReports: null });
});

test("parse: not a preview without patient id or destination", () => {
  assert.equal(parseTransferPreview(null), null);
  assert.equal(parseTransferPreview({ patient: { id: "p" } }), null);
  assert.equal(parseTransferPreview({ patient: {}, destination: { centerId: "c" } }), null);
  assert.equal(parseTransferPreview([]), null);
});

test("transferPreviewOf: only the PATIENT_IN_OTHER_CENTER error", () => {
  const err = new ApiError("PATIENT_IN_OTHER_CENTER", "x", 409, undefined, undefined, body);
  assert.equal(transferPreviewOf(err)?.patient.id, "p-1");
  assert.equal(transferPreviewOf(new ApiError("ENTITY_NOT_FOUND", "x", 404)), null);
  assert.equal(transferPreviewOf(new Error("x")), null);
});

test("mergeUnavailable: permission, not mergeable, blocked", () => {
  const strong = preview.matches[0];
  assert.equal(mergeUnavailable(preview, strong), null);
  assert.equal(mergeUnavailable({ ...preview, canConfirm: { move: true, merge: false } }, strong), "noPermission");
  assert.equal(mergeUnavailable(preview, preview.matches[1]), "notMergeable");
  const blocked = { ...strong, merge: { ...strong.merge!, blocking: [{ code: "OPEN_INVOICE" }] } };
  assert.equal(mergeUnavailable(preview, blocked), "blocked");
});

test("missing: cancellations checkbox only when origin appointments exist", () => {
  const s = { preview, choice: { mode: "move" } as const, acceptPast: false, acceptCancellations: false };
  assert.deepEqual(transferMissing(s), ["acceptCancellations"]);
  assert.deepEqual(transferMissing({ ...s, acceptCancellations: true }), []);
  assert.deepEqual(transferMissing({ ...s, preview: { ...preview, liveAppointmentsInOrigin: [] } }), []);
});

test("missing: past-reports checkbox only on a merge that changes past counts", () => {
  const merge = { mode: "merge", matchId: "m-strong" } as const;
  const s = { preview, choice: merge, acceptPast: false, acceptCancellations: true };
  assert.deepEqual(transferMissing(s), ["acceptPastImpact"]);
  assert.deepEqual(transferMissing({ ...s, acceptPast: true }), []);
  // The move never asks for it, even with the same preview.
  assert.deepEqual(transferMissing({ ...s, choice: { mode: "move" } }), []);
  const noChange = parseTransferPreview({
    ...body,
    matches: [{ ...body.matches[1], merge: { moves: [], blocking: [], pastReports: pastReports(false) } }],
  })!;
  assert.equal(needsPastReportAccept(noChange, merge), false);
});

test("block: move without permission, merge unavailable, unknown match", () => {
  const s = { preview, choice: { mode: "move" } as const, acceptPast: false, acceptCancellations: true };
  assert.equal(transferBlock(s), null);
  assert.equal(transferBlock({ ...s, preview: { ...preview, canConfirm: { move: false, merge: true } } }), "moveNotAllowed");
  assert.equal(transferBlock({ ...s, choice: { mode: "merge", matchId: "m-strong" } }), null);
  assert.equal(transferBlock({ ...s, choice: { mode: "merge", matchId: "m-name" } }), "notMergeable");
  assert.equal(transferBlock({ ...s, choice: { mode: "merge", matchId: "gone" } }), "notMergeable");
});

test("payload: move carries nothing else", () => {
  assert.deepEqual(buildPatientTransfer({ preview, choice: { mode: "move" }, acceptPast: true }), { mode: "move" });
});

test("payload: merge sends intoPatientId, the acceptance only when required AND given", () => {
  const merge = { mode: "merge", matchId: "m-strong" } as const;
  assert.deepEqual(buildPatientTransfer({ preview, choice: merge, acceptPast: true }), {
    mode: "merge",
    intoPatientId: "m-strong",
    acceptPastReportImpact: true,
  });
  assert.deepEqual(buildPatientTransfer({ preview, choice: merge, acceptPast: false }), { mode: "merge", intoPatientId: "m-strong" });
  const noChange = parseTransferPreview({
    ...body,
    matches: [{ ...body.matches[1], merge: { moves: [], blocking: [], pastReports: pastReports(false) } }],
  })!;
  assert.deepEqual(buildPatientTransfer({ preview: noChange, choice: merge, acceptPast: true }), { mode: "merge", intoPatientId: "m-strong" });
});

test("retry error: a fresh PATIENT_IN_OTHER_CENTER reopens with the new body", () => {
  const moved = { ...body, patient: { ...body.patient, centerId: "third", centerName: "CMR Third" } };
  const r = classifyRetryError(new ApiError("PATIENT_IN_OTHER_CENTER", "x", 409, undefined, undefined, moved));
  assert.equal(r.kind, "reopen");
  assert.equal(r.kind === "reopen" && r.preview.patient.centerName, "CMR Third");
  // An unreadable body is not reopened with garbage.
  assert.equal(classifyRetryError(new ApiError("PATIENT_IN_OTHER_CENTER", "x", 409)).kind, "passThrough");
});

test("retry error: PATIENT_MOVED_BOOKING_FAILED carries the moved patient and the cause", () => {
  const err = new ApiError("PATIENT_MOVED_BOOKING_FAILED", "moved", 409, undefined, "appointments.patientMovedBookingFailed", {
    transfer: { patientId: "p-1", mode: "move" },
    cause: { code: "VISIT_IN_PROGRESS", message: "La visita ya está en curso" },
  });
  assert.deepEqual(classifyRetryError(err), {
    kind: "movedBookingFailed",
    patientId: "p-1",
    cause: { code: "VISIT_IN_PROGRESS", message: "La visita ya está en curso", labelKey: undefined },
  });
  const bare = classifyRetryError(new ApiError("PATIENT_MOVED_BOOKING_FAILED", "moved", 409));
  assert.deepEqual(bare, { kind: "movedBookingFailed", patientId: null, cause: { code: "", message: "moved", labelKey: undefined } });
});

test("retry error: dialog-local codes, declined, pass-through", () => {
  for (const code of [
    "PATIENT_TRANSFER_ORIGIN_APPOINTMENT_LOCKED",
    "PATIENT_TRANSFER_NOT_ALLOWED",
    "PATIENT_TRANSFER_INVALID_TARGET",
    "PATIENT_MERGE_CONFLICT",
    "PATIENT_MERGE_CHANGES_PAST_REPORTS",
  ]) {
    assert.equal(classifyRetryError(new ApiError(code, "x", 409)).kind, "inDialog", code);
  }
  assert.equal(classifyRetryError(new ApiError(CONFIRMATION_DECLINED, "x", 428)).kind, "declined");
  const conflict = new ApiError("VALIDATION_ERROR", "x", 400, undefined, "citas.conflicto_horario");
  assert.equal(classifyRetryError(conflict).kind, "passThrough");
  assert.equal(classifyRetryError(new Error("network")).kind, "passThrough");
});

test("isScheduleConflict: by labelKey, not code", () => {
  assert.equal(isScheduleConflict(new ApiError("VALIDATION_ERROR", "x", 400, undefined, "citas.conflicto_horario")), true);
  assert.equal(isScheduleConflict(new ApiError("VALIDATION_ERROR", "x", 400)), false);
  assert.equal(isScheduleConflict(new Error("citas.conflicto_horario")), false);
});

test("mergeConflictBlocking: the list from PATIENT_MERGE_CONFLICT only", () => {
  const err = new ApiError("PATIENT_MERGE_CONFLICT", "x", 409, undefined, "patientMerge.conflict", {
    blocking: [{ code: "OPEN_INVOICE", labelKey: "k", message: "Factura abierta" }, "junk"],
  });
  assert.deepEqual(mergeConflictBlocking(err), [{ code: "OPEN_INVOICE", labelKey: "k", message: "Factura abierta" }]);
  assert.deepEqual(mergeConflictBlocking(new ApiError("PATIENT_MERGE_CONFLICT", "x", 409)), []);
  assert.deepEqual(mergeConflictBlocking(new ApiError("OTHER", "x", 409, undefined, undefined, { blocking: [{ code: "A" }] })), []);
});

test("bookedPatientId: the advisory's survivor, else the saved row's patient", () => {
  assert.equal(bookedPatientId([{ code: "PATIENT_TRANSFERRED", patientId: "m-strong" }], "p-1"), "m-strong");
  assert.equal(bookedPatientId([{ code: "OTHER" }], "p-1"), "p-1");
  assert.equal(bookedPatientId([], undefined), null);
});

const describe = (a: TransferPreview["liveAppointmentsInOrigin"][number]) => `${a.date} ${a.time}`;

test("warnings: PATIENT_TRANSFERRED becomes the counted text", () => {
  const out = transferWarnings(
    [{ code: "PATIENT_TRANSFERRED", mode: "move", patientId: "p-1", packagesTransferred: 1, appointmentsCancelled: ["a-1"] }],
    preview,
    describe,
  );
  assert.deepEqual(out, [
    { code: "PATIENT_TRANSFERRED", labelKey: "appointments.patientTransferred", center: "CMR Caguas", origin: "CMR Bayamon", packages: 1, cancelled: 1 },
  ]);
});

test("warnings: nothing moved and nothing cancelled softens the text", () => {
  const out = transferWarnings([{ code: "PATIENT_TRANSFERRED", packagesTransferred: 0, appointmentsCancelled: [] }], preview, describe);
  assert.deepEqual(out, [{ code: "PATIENT_TRANSFERRED", labelKey: "appointments.patientTransferredQuiet", center: "CMR Caguas" }]);
  // Missing counts read as zero, not as a crash.
  assert.equal(transferWarnings([{ code: "PATIENT_TRANSFERRED" }], preview, describe)[0].labelKey, "appointments.patientTransferredQuiet");
});

test("warnings: failed cancellations list the known appointment, else the BE message", () => {
  const out = transferWarnings(
    [
      {
        code: "PATIENT_TRANSFER_CANCELLATIONS_FAILED",
        failures: [
          { appointmentId: "a-1", code: "X", message: "locked" },
          { appointmentId: "a-unknown", code: "Y", message: "Cita 99 bloqueada" },
        ],
      },
    ],
    preview,
    describe,
  );
  assert.deepEqual(out, [
    {
      code: "PATIENT_TRANSFER_CANCELLATIONS_FAILED",
      labelKey: "appointments.patientTransferCancellationsFailed",
      origin: "CMR Bayamon",
      list: "2026-12-02 10:00; Cita 99 bloqueada",
    },
  ]);
});

test("warnings: other warnings pass through untouched", () => {
  const other = { code: "CUPO_EXCEDIDO", labelKey: "citas.cupo", cupo: 3 };
  assert.deepEqual(transferWarnings([other], preview, describe), [other]);
});
