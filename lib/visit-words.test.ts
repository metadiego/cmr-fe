import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// One word per number on every screen (owner, 29-dec-2026; cmr-be docs/specs/reports-one-engine.md
// §5.6): arrived = «Llegó / Llegaron», that one visit is done = «Asistido». «Atendidas» stays for
// calls answered.
type Tree = { [key: string]: Tree | string };
const load = (lang: string): Tree =>
  JSON.parse(readFileSync(new URL(`../messages/${lang}.json`, import.meta.url), "utf8"));
const catalogues = { es: load("es"), en: load("en") };
const text = (lang: "es" | "en", path: string) =>
  path.split(".").reduce<Tree | string | undefined>(
    (node, key) => (typeof node === "object" ? node[key] : undefined),
    catalogues[lang],
  );

const WORDS: Record<string, [es: string, en: string]> = {
  // Arrived
  "reports.attendance.col.arrived": ["Llegaron", "Arrived"],
  "reports.attendance.col.arrivedPatients": ["Pacientes que llegaron", "Patients who arrived"],
  "reports.analytics.status.attended": ["Llegó", "Arrived"],
  "callcenter.consultations.step.arrived": ["Llegaron", "Arrived"],
  "callcenter.supervision.kpi.attended": ["Llegaron", "Arrived"],
  "callcenter.supervision.metric.attended": ["Llegaron", "Arrived"],
  "callcenter.supervision.col.attended": ["Llegaron", "Arrived"],
  "callcenter.supervision.col.notAttended": ["No llegaron", "Did not arrive"],
  "callcenter.supervision.appointmentOutcome.attended": ["Llegó", "Arrived"],
  "callcenter.supervision.appointmentOutcome.not_attended": ["No llegó", "Did not arrive"],
  // The visit is done
  "reports.attendance.col.finished": ["Asistidos", "Attended"],
  "reports.attendance.finishedHint": ["Visitas marcadas como Asistido", "Visits marked Attended"],
  "callcenter.consultations.step.attended": ["Asistidos", "Attended"],
  "callcenter.consultations.col.newAttended": ["Nuevos asistidos", "New attended"],
  "callcenter.consultations.col.followUpsAttended": ["Seguimientos asistidos", "Follow-ups attended"],
  "citas.estado.atendida": ["Asistida", "Attended"],
  "lifecycle.label.medical.done": ["Asistida", "Attended"],
  "appointments.actions.event.atendida": ["Asistida", "Attended"],
  "appointments.estados.atendida": ["Asistida", "Attended"],
  "changeLog.status.atendida": ["Asistida", "Attended"],
  "nuevaCita.stepAttended": ["Asistido", "Attended"],
  "medicoHub.attended": ["Asistidas", "Attended"],
  "patientDesk.serviceDone": ["Asistido", "Attended"],
  "patientDesk.queue.consultation.inConsultationBadge": [
    "{n} en consulta: pendientes de marcar asistido",
    "{n} in consultation: still to be marked attended",
  ],
  "patientDesk.doctorSummary.attended": ["Asistidos", "Attended"],
  "patientDesk.doctorSummary.attendedN": ["{n} asistidos", "{n} attended"],
  "rightNow.kpi.attended": ["Asistidos", "Attended"],
  "rightNow.patients.attended": ["Asistidos", "Attended"],
  "rightNow.doctors.colAttended": ["Asistidos", "Attended"],
  "rightNow.doctors.byAttended": ["Por asistidos", "By attended"],
  "rightNow.services.colCompleted": ["Asistidos", "Attended"],
  "rightNow.services.completedList": ["Asistidos · {service}", "Attended · {service}"],
  "citas.accion.atender": ["Marcar asistida", "Mark attended"],
  // Calls answered: not visits, these keep their word
  "callcenter.kpiAnswered": ["Atendidas", "Answered"],
  "callcenter.colAnswered": ["Atendidas", "Answered"],
  "callcenter.tabAnswered": ["Atendidas", "Answered"],
  "callcenter.status.contestada": ["Atendida", "Answered"],
  "callcenter.assistantReport.kpiAnswered": ["Atendidas", "Answered"],
};

for (const [path, [es, en]] of Object.entries(WORDS)) {
  test(`visit words: ${path}`, () => {
    assert.equal(text("es", path), es);
    assert.equal(text("en", path), en);
  });
}

test("visit words: the supervision sentence counts arrivals", () => {
  assert.match(String(text("es", "callcenter.supervision.summary")), /\{attended\} ya llegaron/);
  assert.match(String(text("en", "callcenter.supervision.summary")), /\{attended\} already arrived/);
});
test("visit words: the answered-calls sentence keeps «atendidas»", () => {
  assert.match(String(text("es", "callcenter.cardBreakdown")), /\{answered\} atendidas/);
});
test("visit words: the attendance report has no column left with the old meaning", () => {
  for (const lang of ["es", "en"] as const) {
    assert.equal(text(lang, "reports.attendance.col.attended"), undefined);
    assert.equal(text(lang, "reports.attendance.col.attendedPatients"), undefined);
  }
});
