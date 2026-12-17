import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildBookingResult,
  printCenterId,
  resultCenter,
  resultPatient,
  serviceBookingResult,
  trainBookingResult,
  upcomingBookingResult,
  type BookingResultItem,
} from "./booking-result.ts";

const base = {
  mode: "booked" as const,
  patient: { name: "Ana", record: "123" },
  center: { name: "CMR Caguas" },
  skipped: [] as { date: string; reason: string }[],
  warnings: [] as string[],
};
const item = (date: string, time: string, typeName = "Consulta", extra: Partial<BookingResultItem> = {}): BookingResultItem => ({
  date,
  time,
  typeName,
  kind: "medical",
  ...extra,
});

test("buildBookingResult: sorts by date then time", () => {
  const r = buildBookingResult({
    ...base,
    items: [item("2026-12-02", "09:00"), item("2026-12-01", "14:00"), item("2026-12-01", "08:30")],
  });
  assert.deepEqual(
    r.items.map((i) => `${i.date} ${i.time}`),
    ["2026-12-01 08:30", "2026-12-01 14:00", "2026-12-02 09:00"],
  );
});

test("buildBookingResult: dedupes identical date+time+typeName, keeps different types", () => {
  const r = buildBookingResult({
    ...base,
    items: [item("2026-12-01", "08:00"), item("2026-12-01", "08:00"), item("2026-12-01", "08:00", "Laser")],
  });
  assert.equal(r.items.length, 2);
});

test("buildBookingResult: a skipped date that was also created is dropped from skipped", () => {
  const r = buildBookingResult({
    ...base,
    items: [item("2026-12-01", "08:00")],
    skipped: [
      { date: "2026-12-01", reason: "full" },
      { date: "2026-12-08", reason: "holiday" },
    ],
  });
  assert.deepEqual(r.skipped, [{ date: "2026-12-08", reason: "holiday" }]);
});

test("buildBookingResult: a moved item keeps its `from`", () => {
  const from = { date: "2026-12-01", time: "08:00" };
  const r = buildBookingResult({ ...base, mode: "moved", items: [item("2026-12-03", "10:00", "Consulta", { from })] });
  assert.deepEqual(r.items[0].from, from);
});

test("resultPatient: display name, record and phone; missing ones stay null", () => {
  assert.deepEqual(resultPatient({ firstName: "Ana", lastName: "Ruiz", medicalRecordNumber: "77", primaryPhone: "787-000-0000" }), {
    name: "Ana Ruiz",
    record: "77",
    phone: "787-000-0000",
  });
  assert.deepEqual(resultPatient({ firstName: "Ana", lastName: null, displayName: "Ana R." }), {
    name: "Ana R.",
    record: null,
    phone: null,
  });
});

test("resultPatient / resultCenter: the id travels when there is one (the sheet's same-day read)", () => {
  assert.equal(resultPatient({ id: "p1", firstName: "Ana", lastName: null }).id, "p1");
  assert.equal(resultCenter({ id: "c1", name: "CMR Caguas" }).id, "c1");
});

test("resultCenter: name, phone and address; missing ones are null, an unknown center is blank", () => {
  assert.deepEqual(resultCenter({ name: "CMR Caguas", phone: "787-000-0000" }), {
    name: "CMR Caguas",
    phone: "787-000-0000",
    address: null,
  });
  assert.deepEqual(resultCenter(undefined), { name: "", phone: null, address: null });
});

test("serviceBookingResult: service items with HH:MM times, sorted, skipped and warnings kept", () => {
  const r = serviceBookingResult({
    patient: { name: "Ana" },
    center: { name: "CMR Caguas" },
    serviceName: "Laser",
    created: [
      { date: "2026-12-08", time: "10:00:00" },
      { date: "2026-12-01", time: "09:30" },
    ],
    skipped: [{ date: "2026-12-15", reason: "already has it" }],
    warnings: ["over capacity"],
  });
  assert.equal(r.mode, "booked");
  assert.deepEqual(r.items, [
    { date: "2026-12-01", time: "09:30", typeName: "Laser", kind: "service", id: undefined },
    { date: "2026-12-08", time: "10:00", typeName: "Laser", kind: "service", id: undefined },
  ]);
  assert.deepEqual(r.skipped, [{ date: "2026-12-15", reason: "already has it" }]);
  assert.deepEqual(r.warnings, ["over capacity"]);
});

test("buildBookingResult: the same warning (or skipped date + reason) twice is listed once", () => {
  const r = buildBookingResult({
    mode: "booked",
    patient: { name: "Ana" },
    center: { name: "C" },
    items: [],
    skipped: [
      { date: "2026-12-01", reason: "lleno" },
      { date: "2026-12-01", reason: "lleno" },
    ],
    warnings: ["Cupo lleno", "Revisar pago", "Cupo lleno"],
  });
  assert.deepEqual(r.warnings, ["Cupo lleno", "Revisar pago"]);
  assert.deepEqual(r.skipped, [{ date: "2026-12-01", reason: "lleno" }]);
});

const trainBase = {
  patient: { name: "RIVERA SOTO, ANA", record: "10482" },
  center: { name: "CMR Bayamon", phone: null, address: null },
  serviceName: (id: string) => ({ laser: "Láser", emtt: "EMTT" })[id] ?? id,
  fallbackTime: () => "10:00",
  warnings: [] as string[],
};

test("trainBookingResult lists one row per leg in time order", () => {
  const r = trainBookingResult({
    ...trainBase,
    sessions: [
      { serviceId: "emtt", date: "2026-11-24", time: "09:10" },
      { serviceId: "laser", date: "2026-11-24", time: "09:00:00" },
    ],
  });
  assert.equal(r.mode, "booked");
  assert.deepEqual(r.items, [
    { date: "2026-11-24", time: "09:00", typeName: "Láser", kind: "service", id: undefined },
    { date: "2026-11-24", time: "09:10", typeName: "EMTT", kind: "service", id: undefined },
  ]);
  assert.deepEqual(r.skipped, []);
});

test("trainBookingResult uses the day's entry time when a session has none", () => {
  const r = trainBookingResult({ ...trainBase, sessions: [{ serviceId: "laser", date: "2026-11-25T00:00:00", time: null }] });
  assert.deepEqual(r.items, [{ date: "2026-11-25", time: "10:00", typeName: "Láser", kind: "service", id: undefined }]);
});

test("upcomingBookingResult: mode 'upcoming', a medical item keeps its doctor, a service item drops it", () => {
  const r = upcomingBookingResult({
    patient: { name: "Ana" },
    center: { name: "CMR Caguas" },
    appointments: [
      { date: "2026-12-08", time: "10:00", kind: "medical", typeName: "Consulta", doctor: "Dr. Ruiz" },
      { date: "2026-12-01", time: "09:30", kind: "service", typeName: "Láser", doctor: null },
    ],
  });
  assert.equal(r.mode, "upcoming");
  assert.deepEqual(r.items, [
    { date: "2026-12-01", time: "09:30", typeName: "Láser", kind: "service", doctor: undefined, id: undefined },
    { date: "2026-12-08", time: "10:00", typeName: "Consulta", kind: "medical", doctor: "Dr. Ruiz", id: undefined },
  ]);
});

test("upcomingBookingResult: an appointment with no time prints at 00:00, never crashes", () => {
  const r = upcomingBookingResult({
    patient: { name: "Ana" },
    center: { name: "CMR Caguas" },
    appointments: [{ date: "2026-12-01", time: null, kind: "medical", typeName: "Consulta" }],
  });
  assert.equal(r.items[0].time, "00:00");
});

test("serviceBookingResult / trainBookingResult: the session id travels onto the item («Enviar por SMS» needs it)", () => {
  const svc = serviceBookingResult({
    patient: { name: "Ana" },
    center: { name: "CMR Caguas" },
    serviceName: "Laser",
    created: [{ date: "2026-12-01", time: "09:30", id: "s1" }],
    skipped: [],
    warnings: [],
  });
  assert.equal(svc.items[0].id, "s1");
  const train = trainBookingResult({
    ...trainBase,
    sessions: [{ serviceId: "laser", date: "2026-11-24", time: "09:00", id: "s2" }],
  });
  assert.equal(train.items[0].id, "s2");
});

test("trainBookingResult lists a repeated warning once", () => {
  const r = trainBookingResult({
    ...trainBase,
    sessions: [{ serviceId: "laser", date: "2026-11-24", time: "09:00" }],
    warnings: ["Lleno", "Lleno"],
  });
  assert.deepEqual(r.warnings, ["Lleno"]);
});

test("printCenterId: the center most of the appointments belong to, not the screen's", () => {
  const appts = [{ centerId: "caguas" }, { centerId: "bayamon" }, { centerId: "caguas" }];
  assert.equal(printCenterId(appts, "bayamon"), "caguas");
});

test("printCenterId: a tie goes to the first listed; no center on any falls back to the screen's", () => {
  assert.equal(printCenterId([{ centerId: "b" }, { centerId: "a" }], "x"), "b");
  assert.equal(printCenterId([{ centerId: null }, {}], "x"), "x");
  assert.equal(printCenterId([], null), undefined);
});
