import { test } from "node:test";
import assert from "node:assert/strict";

import { groupByDate,
  fromCita,
  fromSesion,
  railActions,
  splitUpcomingPast,
  startedToday,
  type PatientAppointment,
} from "./patient-appointments.ts";
import type { Cita } from "../../api/citas.ts";
import type { Sesion } from "../../api/frontdesk.ts";

function cita(over: Record<string, unknown>): Cita {
  return {
    id: "c1",
    appointmentTypeId: "t1",
    date: "2026-11-10",
    time: "9:00",
    status: "programada",
    doctorName: "Dra. Paz",
    ...over,
  } as unknown as Cita;
}
function sesion(over: Record<string, unknown>): Sesion {
  return {
    id: "s1",
    serviceId: "sv1",
    date: "2026-11-10",
    time: "09:30:00",
    status: "pendiente",
    ...over,
  } as unknown as Sesion;
}
function item(over: Partial<PatientAppointment>): PatientAppointment {
  return {
    id: "x",
    kind: "medical",
    typeId: "t",
    date: "2026-11-10",
    time: "09:00",
    status: "programada",
    withLabel: null,
    isLive: true,
    rescheduled: false,
    showedUp: false,
    stageLabel: "booked",
    ...over,
  };
}

test("fromCita normalises time and maps the doctor", () => {
  const a = fromCita(cita({}));
  assert.equal(a.kind, "medical");
  assert.equal(a.typeId, "t1");
  assert.equal(a.time, "09:00");
  assert.equal(a.withLabel, "Dra. Paz");
  assert.equal(a.isLive, true);
  assert.equal(a.showedUp, false);
  assert.equal(fromCita(cita({ status: "atendida", doctorName: undefined })).withLabel, null);
  assert.equal(fromCita(cita({ status: "atendida" })).isLive, false);
  assert.equal(fromCita(cita({ status: "atendida" })).showedUp, true);
  assert.equal(fromCita(cita({ status: "en_consulta" })).showedUp, true);
});

test("fromSesion maps service, normalises time, no invented label", () => {
  const a = fromSesion(sesion({}));
  assert.equal(a.kind, "service");
  assert.equal(a.typeId, "sv1");
  assert.equal(a.time, "09:30");
  assert.equal(a.withLabel, null);
  assert.equal(a.isLive, true);
  assert.equal(a.showedUp, false);
  assert.equal(fromSesion(sesion({ status: "asistido", time: null })).time, null);
  assert.equal(fromSesion(sesion({ status: "asistido" })).showedUp, true);
  assert.equal(fromSesion(sesion({ status: "en_terapia" })).showedUp, true);
  assert.equal(fromSesion(sesion({ status: "cancelada" })).isLive, false);
});

test("upcoming interleaves medical and service by date and time", () => {
  const { upcoming } = splitUpcomingPast(
    [
      item({ id: "a", date: "2026-11-12", time: "08:00" }),
      item({ id: "b", kind: "service", date: "2026-11-10", time: "10:00" }),
      item({ id: "c", date: "2026-11-10", time: "09:00" }),
    ],
    "2026-11-04",
  );
  assert.deepEqual(upcoming.map((i) => i.id), ["c", "b", "a"]);
});

test("a cancelled future item goes to past", () => {
  const { upcoming, past } = splitUpcomingPast(
    [item({ id: "a", date: "2026-11-12", status: "cancelada", isLive: false })],
    "2026-11-04",
  );
  assert.equal(upcoming.length, 0);
  assert.deepEqual(past.map((i) => i.id), ["a"]);
});

test("a rescheduled item (stage group rescheduled) is dropped from upcoming and past", () => {
  const r = splitUpcomingPast(
    [
      item({ id: "a", date: "2026-11-12", status: "reprogramada", rescheduled: true, isLive: false }),
      item({ id: "b", date: "2026-10-01", status: "reprogramada", rescheduled: true, isLive: false }),
    ],
    "2026-11-04",
  );
  assert.equal(r.upcoming.length + r.past.length, 0);
});

test("past is capped at 5 and newest first", () => {
  const items = Array.from({ length: 8 }, (_, i) =>
    item({ id: `p${i}`, date: `2026-10-0${i + 1}`, status: "atendida", isLive: false }),
  );
  const { past } = splitUpcomingPast(items, "2026-11-04");
  assert.deepEqual(past.map((i) => i.id), ["p7", "p6", "p5", "p4", "p3"]);
});

test("null time sorts after timed items on the same day", () => {
  const { upcoming } = splitUpcomingPast(
    [item({ id: "n", time: null }), item({ id: "t", time: "15:00" })],
    "2026-11-04",
  );
  assert.deepEqual(upcoming.map((i) => i.id), ["t", "n"]);
});

test("a live item today is upcoming; a live item in the past goes to past", () => {
  const { upcoming, past } = splitUpcomingPast(
    [item({ id: "today", date: "2026-11-04" }), item({ id: "old", date: "2026-11-01" })],
    "2026-11-04",
  );
  assert.deepEqual(upcoming.map((i) => i.id), ["today"]);
  assert.deepEqual(past.map((i) => i.id), ["old"]);
});

test("both kinds carry the appointment's center (the tenant for its cancel and move)", () => {
  assert.equal(fromCita(cita({ clinicId: "cag" })).centerId, "cag");
  assert.equal(fromCita(cita({})).centerId, null);
  assert.equal(fromSesion(sesion({ clinicId: "bay" })).centerId, "bay");
  assert.equal(fromSesion(sesion({})).centerId, null);
});

const appt = (over: Partial<PatientAppointment> = {}): PatientAppointment => ({
  id: "a1",
  kind: "medical",
  typeId: "t",
  date: "2026-11-10",
  time: "10:00",
  status: "programada",
  withLabel: null,
  isLive: true,
  rescheduled: false,
  showedUp: false,
  stageLabel: "booked",
  ...over,
});
const only = (...perms: string[]) => (p: string) => perms.includes(p);
const ctx = { past: false, todayIso: "2026-11-09", nowTime: "12:00" };

test("railActions: medical move/cancel need citas.create + citas.update; edit needs citas.update", () => {
  assert.deepEqual(railActions(appt(), { ...ctx, can: only("citas.update") }), {
    move: false,
    edit: true,
    cancel: false,
  });
  assert.deepEqual(railActions(appt(), { ...ctx, can: only("citas.update", "citas.create") }), {
    move: true,
    edit: true,
    cancel: true,
  });
  assert.deepEqual(railActions(appt(), { ...ctx, can: only("citas.create") }), {
    move: false,
    edit: false,
    cancel: false,
  });
});

test("railActions: service cancel needs frontdesk.create + frontdesk.update; move frontdesk.update", () => {
  const s = appt({ kind: "service" });
  assert.deepEqual(railActions(s, { ...ctx, can: only("frontdesk.update") }), {
    move: true,
    edit: false,
    cancel: false,
  });
  assert.deepEqual(railActions(s, { ...ctx, can: only("frontdesk.update", "frontdesk.create") }), {
    move: true,
    edit: false,
    cancel: true,
  });
});

test("railActions: past ones, and today's already started once the patient showed up, offer nothing", () => {
  const all = () => true;
  const none = { move: false, edit: false, cancel: false };
  assert.deepEqual(railActions(appt(), { ...ctx, past: true, can: all }), none);
  const today = appt({ date: "2026-11-09", time: "09:00" });
  // Not shown up yet (pending/confirmed): started-today alone does not block it (cmr-be owner report, 11-dic-2026).
  assert.deepEqual(railActions(today, { ...ctx, can: all }), { move: true, edit: true, cancel: true });
  assert.deepEqual(railActions({ ...today, showedUp: true, status: "presente" }, { ...ctx, can: all }), none);
  assert.equal(startedToday(today, "2026-11-09", "09:00"), false);
  assert.equal(startedToday(today, "2026-11-09", "9:01"), true);
  assert.equal(startedToday(appt({ date: "2026-11-09", time: null }), "2026-11-09", "23:00"), false);
  assert.deepEqual(railActions(appt({ date: "2026-11-09", time: "13:00" }), { ...ctx, can: all }), {
    move: true,
    edit: true,
    cancel: true,
  });
});

test("railActions: a today row already attended (asistido/atendida/en_terapia) with the hour past offers nothing", () => {
  const all = () => true;
  const none = { move: false, edit: false, cancel: false };
  const pastHour = { date: "2026-11-09", time: "09:00" };
  assert.deepEqual(railActions(appt({ ...pastHour, kind: "service", showedUp: true, status: "en_terapia" }), { ...ctx, can: all }), none);
  assert.deepEqual(railActions(appt({ ...pastHour, kind: "service", showedUp: true, status: "asistido" }), { ...ctx, can: all }), none);
  assert.deepEqual(railActions(appt({ ...pastHour, showedUp: true, status: "atendida" }), { ...ctx, can: all }), none);
  // Future time today, already shown up (early arrival): the hour has not passed, so it is still offered.
  assert.deepEqual(railActions(appt({ date: "2026-11-09", time: "13:00", showedUp: true, status: "presente" }), { ...ctx, can: all }), {
    move: true,
    edit: true,
    cancel: true,
  });
});

test("fromCita reads the stage group: not served is not live; a row read by its stage columns alone counts", () => {
  // Not served: stored as `cancelada` with an arrival stamp (derived), or by its stages.
  assert.equal(fromCita(cita({ status: "cancelada", arrivedAt: "2026-11-10T13:00:00Z" })).isLive, false);
  assert.equal(
    fromCita(cita({ status: "cancelada", bookingStatus: "arrived", careStatus: "not_served", syncedStatus: "cancelada" })).isLive,
    false,
  );
  // No old value: the stage columns decide.
  assert.equal(fromCita(cita({ status: undefined, bookingStatus: "confirmed", careStatus: null })).isLive, true);
  assert.equal(fromCita(cita({ status: undefined, bookingStatus: "arrived", careStatus: "done" })).isLive, false);
  // A status the mapping does not know is not live, as before.
  assert.equal(fromCita(cita({ status: "rara" })).isLive, false);
});

test("fromSesion reads the stage group: a called session is live; not served is not", () => {
  assert.equal(fromSesion(sesion({ status: "presente", calledAt: "2026-11-10T13:00:00Z" })).isLive, true);
  assert.equal(
    fromSesion(sesion({ status: "presente", bookingStatus: "arrived", careStatus: "called", syncedStatus: "presente" })).isLive,
    true,
  );
  assert.equal(fromSesion(sesion({ status: "cancelada", presentAt: "2026-11-10T13:00:00Z" })).isLive, false);
  assert.equal(fromSesion(sesion({ status: undefined, bookingStatus: "arrived", careStatus: "in_therapy" })).isLive, true);
});

test("a rescheduled appointment is dropped by its stage group, also when read by its stage columns alone", () => {
  const moved = fromCita(cita({ id: "m", status: undefined, bookingStatus: "rescheduled", date: "2026-11-12" }));
  const old = fromCita(cita({ id: "o", status: "reprogramada", date: "2026-10-01" }));
  const kept = fromCita(cita({ id: "k", status: "cancelada", arrivedAt: "2026-11-10T13:00:00Z", date: "2026-11-12" }));
  const r = splitUpcomingPast([moved, old, kept], "2026-11-04");
  assert.deepEqual([...r.upcoming, ...r.past].map((i) => i.id), ["k"]);
});

test("the status label comes from the stage: not served is told apart, a called session waits, unknown has none", () => {
  assert.equal(fromCita(cita({ status: "atendida" })).stageLabel, "done");
  assert.equal(fromCita(cita({ status: "cancelada" })).stageLabel, "cancelled");
  assert.equal(fromCita(cita({ status: "cancelada", arrivedAt: "2026-11-10T13:00:00Z" })).stageLabel, "not_served");
  assert.equal(fromCita(cita({ status: undefined, bookingStatus: "arrived", careStatus: "triage" })).stageLabel, "triage");
  assert.equal(fromSesion(sesion({ status: "presente", calledAt: "2026-11-10T13:00:00Z" })).stageLabel, "waiting");
  assert.equal(fromSesion(sesion({ status: "cancelada", presentAt: "2026-11-10T13:00:00Z" })).stageLabel, "not_served");
  assert.equal(fromSesion(sesion({ status: "pendiente" })).stageLabel, "upcoming");
  assert.equal(fromSesion(sesion({ status: "rara" })).stageLabel, null);
});

test("groupByDate: one group per day, in order, each keeping its rows' order", () => {
  const at = (id: string, date: string) => ({ id, date });
  const days = groupByDate([at("a", "2027-01-02"), at("b", "2027-01-02T00:00:00"), at("c", "2027-01-05"), at("d", "2027-01-09")]);
  assert.deepEqual(
    days.map((d) => [d.date, d.items.map((i) => i.id)]),
    [
      ["2027-01-02", ["a", "b"]],
      ["2027-01-05", ["c"]],
      ["2027-01-09", ["d"]],
    ],
  );
  assert.deepEqual(groupByDate([]), []);
});
