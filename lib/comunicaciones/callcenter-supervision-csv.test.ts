import { test } from "node:test";
import assert from "node:assert/strict";

import {
  combineSupervisionCsvBlocks,
  supervisionCentersCsv,
  supervisionDetailCsv,
  supervisionRankingCsv,
} from "./callcenter-supervision-csv.ts";
import type {
  MissedAssignedSupervisionByOperatorRow,
  MissedAssignedSupervisionCenterRow,
  MissedAssignedSupervisionRow,
  MissedAssignedSupervisionRowItem,
} from "../api/callcenter-missed-assigned.ts";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}(${Object.values(values).join(",")})` : key;

function row(over: Partial<MissedAssignedSupervisionRow> = {}): MissedAssignedSupervisionRow {
  return {
    assigned: 10,
    calledBack: 6,
    calledBackByAssignee: 4,
    calledBackByOther: 1,
    calledBackByUnknown: 1,
    answered: 5,
    minutesToFirstCall: { median: 12, average: 15 },
    contacted: 4,
    done: 3,
    doneAuto: 1,
    calledIn: 1,
    registered: 2,
    booked: 3,
    bookedBy: { operator: 2, assistant: 0, front_desk: 1, other: 0 },
    attended: 2,
    upcoming: 1,
    notAttended: 0,
    worked: 6,
    resolvedWithoutCallback: 1,
    untouched: 2,
    expired: 1,
    byOrigin: {
      portfolio: { assigned: 4, calledBack: 3, registered: 0, booked: 1, attended: 1 },
      knownPatient: { assigned: 3, calledBack: 2, registered: 0, booked: 1, attended: 1 },
      newCaller: { assigned: 3, calledBack: 1, registered: 2, booked: 1, attended: 0 },
    },
    rates: { calledBack: 60, answered: 50, contacted: 40, registered: 20, booked: 30, attended: 20, untouched: 20, expired: 10 },
    ...over,
  };
}

test("supervisionRankingCsv: header, one row per operator, and a TOTAL row at the end", () => {
  const byOperator: MissedAssignedSupervisionByOperatorRow[] = [
    { ...row(), staffId: "s1", staffName: "Carla", rank: 1, shareOfAssigned: 32.5, targetShare: 25 },
  ];
  const total = row({ assigned: 10 });
  const out = supervisionRankingCsv(byOperator, total, { t, formatMinutes: (m) => (m == null ? "—" : `${m}m`) });
  assert.equal(out.length, 3); // header + 1 operator + total
  assert.equal(out[1][0], 1);
  assert.equal(out[1][1], "Carla");
  assert.equal(out[1][5], "60%"); // calledBack rate
  assert.equal(out[1][16], 1); // doneAuto
  assert.equal(out[1][17], "32.5%"); // shareOfAssigned
  assert.equal(out[1][18], "25%"); // targetShare
  assert.equal(out[2][1], "totalRow");
  assert.equal(out[2][17], ""); // the TOTAL row has no operator share to compare
});

test("supervisionRankingCsv: targetShare null -> 'excluded', never blank or 'null'", () => {
  const byOperator: MissedAssignedSupervisionByOperatorRow[] = [
    { ...row(), staffId: "s2", staffName: "Ivelisse", rank: 2, shareOfAssigned: 0, targetShare: null },
  ];
  const out = supervisionRankingCsv(byOperator, row(), { t, formatMinutes: () => "—" });
  assert.equal(out[1][18], "excluded");
});

test("supervisionCentersCsv: 'Sin cita' row keeps its own label, no re-sorting", () => {
  const rows: MissedAssignedSupervisionCenterRow[] = [
    { centerId: "c1", centerName: "Caguas", numbers: 5, appointments: 3, attended: 2, upcoming: 1, notAttended: 0, newCallers: 1, shareOfAssigned: 50 },
    { centerId: null, centerName: null, numbers: 2, appointments: 0, attended: 0, upcoming: 0, notAttended: 0, newCallers: 1, shareOfAssigned: null },
  ];
  const out = supervisionCentersCsv(rows, { t });
  assert.equal(out[1][0], "Caguas");
  assert.equal(out[2][0], "noAppointmentCenter");
  assert.equal(out[2][7], ""); // null share -> blank, never "null"
});

test("supervisionDetailCsv: one row per number, first booking only", () => {
  const items: MissedAssignedSupervisionRowItem[] = [
    {
      assignmentId: "a1",
      number: "787-555-0100",
      day: "2026-12-16",
      rangeDay: "2026-12-16",
      assignedAt: "2026-12-16T12:00:00Z",
      staffId: "s1",
      staffName: "Carla",
      operatorRank: 1,
      operatorShareOfAssigned: 32.5,
      operatorTargetShare: 25,
      origin: "known_patient",
      patientId: "p1",
      patientName: "Ana Pérez",
      status: "worked",
      callbacks: 2,
      firstCallbackAt: "2026-12-16T13:00:00Z",
      firstCallbackStaffName: "Carla",
      minutesToFirstCall: 60,
      calledBackBy: "assignee",
      answered: true,
      contacted: true,
      done: false,
      autoDone: false,
      calledIn: false,
      registered: false,
      booked: true,
      bookedBy: ["operator"],
      appointmentOutcome: "upcoming",
      bookings: [
        { appointmentId: "ap1", centerId: "c1", centerName: "Caguas", status: "booked", date: "2026-12-20", by: "s1", outcome: null },
        { appointmentId: "ap2", centerId: "c1", centerName: "Caguas", status: "cancelled", date: "2026-12-21", by: "s1", outcome: null },
      ],
    },
  ];
  const out = supervisionDetailCsv(items, {
    t,
    tOrigin: (o) => `origin:${o}`,
    tStatus: (s) => `status:${s}`,
    formatDate: (iso) => `fmt:${iso}`,
  });
  assert.equal(out.length, 2);
  assert.equal(out[1][0], "787-555-0100");
  assert.equal(out[1][3], "32.5%"); // operatorShareOfAssigned
  assert.equal(out[1][4], "25%"); // operatorTargetShare
  assert.equal(out[1][5], "origin:known_patient");
  assert.equal(out[1][12], "Caguas"); // only the first booking
  assert.equal(out[1][13], "fmt:2026-12-20");
});

test("combineSupervisionCsvBlocks: one blank row between each block", () => {
  const out = combineSupervisionCsvBlocks([
    [["a"], ["b"]],
    [["c"]],
  ]);
  assert.deepEqual(out, [["a"], ["b"], [], ["c"]]);
});
