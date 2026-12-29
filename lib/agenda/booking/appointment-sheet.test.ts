import { test } from "node:test";
import assert from "node:assert/strict";

import { buildAppointmentSheetHtml, dayLines, APPOINTMENT_SHEET_CSS, sheetLayout, type AppointmentSheetInput } from "./appointment-sheet.ts";

const base: AppointmentSheetInput = {
  lang: "es",
  logoUrl: "https://app.example/img/logo_cmr_bw.png",
  center: { name: "CMR Bayamon", address: "51 Calle Dr. Santiago Veve, Bayamón, 00961", phone: "787-780-7575" },
  heading: "Sus próximas citas",
  patientName: "Perez, Juanito",
  record: "Récord 1234",
  rows: [
    {
      weekday: "mié",
      day: "9",
      month: "dic",
      dateLong: "miércoles, 9 de diciembre de 2026",
      time: "11:00",
      service: "CONSULTA NUEVA",
      doctor: null,
    },
  ],
  callUs: "Si no puede asistir, llame al 787-780-7575.",
  printedOn: "Impreso el 25 nov 2026",
};

test("appointment sheet: a full document titled by the center, in the app's language", () => {
  const html = buildAppointmentSheetHtml(base);
  assert.match(html, /^<!doctype html><html lang="es">/);
  assert.match(html, /<title>CMR Bayamon<\/title>/);
});

test("appointment sheet: black-and-white letterhead with the logo, center name, address and phone", () => {
  const html = buildAppointmentSheetHtml(base);
  assert.match(html, /<img class="logo" src="https:\/\/app.example\/img\/logo_cmr_bw.png" alt="">/);
  assert.match(html, /<div class="center-name">CMR Bayamon<\/div>/);
  assert.match(html, /51 Calle Dr. Santiago Veve, Bayamón, 00961/);
  assert.match(html, /787-780-7575/);
  // No colour anywhere: the sheet is printed on a black-and-white printer.
  assert.doesNotMatch(APPOINTMENT_SHEET_CSS, /#0f3d5e/);
});

test("appointment sheet: one compact line per day with its date, time and service (no long date)", () => {
  const html = buildAppointmentSheetHtml(base);
  assert.equal(html.match(/<li class="day">/g)?.length, 1);
  assert.equal(html.match(/<div class="appt">/g)?.length, 1);
  assert.match(html, /<span class="wd">mié<\/span><span class="dn">9<\/span><span class="mo">dic<\/span>/);
  assert.doesNotMatch(html, /miércoles, 9 de diciembre de 2026/);
  assert.match(html, /<div class="time">11:00<\/div>/);
  assert.match(html, /<div class="service">CONSULTA NUEVA<\/div>/);
});

test("appointment sheet: several appointments on one day share one date tile and the day's first time", () => {
  const second = { ...base.rows[0], time: "14:30", service: "TERAPIA PRP" };
  const other = { ...base.rows[0], weekday: "vie", day: "11", dateLong: "viernes, 11 de diciembre de 2026", time: "9:30" };
  const html = buildAppointmentSheetHtml({ ...base, rows: [base.rows[0], second, other] });
  assert.equal(html.match(/<li class="day">/g)?.length, 2);
  assert.equal(html.match(/<div class="appt">/g)?.length, 2);
  assert.equal(html.match(/<span class="dn">9<\/span>/g)?.length, 1);
  assert.match(html, /<div class="time">11:00<\/div><div class="what"><div class="service">CONSULTA NUEVA<\/div><div class="service">TERAPIA PRP<\/div>/);
  assert.doesNotMatch(html, /14:30/);
  assert.match(html, /<div class="time">9:30<\/div>/);
});

test("appointment sheet: doctor and the moved-from line only when there is one (never a blank)", () => {
  assert.doesNotMatch(buildAppointmentSheetHtml(base), /class="doctor"|class="moved"/);
  const html = buildAppointmentSheetHtml({
    ...base,
    rows: [{ ...base.rows[0], doctor: "Dra. López", movedFrom: "Antes: mar, 24 nov · 9:00" }],
  });
  assert.match(html, /<div class="doctor">Dra. López<\/div>/);
  assert.match(html, /<div class="moved">Antes: mar, 24 nov · 9:00<\/div>/);
});

test("appointment sheet: missing address, phone, record and call-us line are omitted", () => {
  const html = buildAppointmentSheetHtml({ ...base, center: { name: "CMR" }, record: null, callUs: null });
  assert.doesNotMatch(html, /class="center-line"/);
  assert.doesNotMatch(html, /class="record"/);
  assert.doesNotMatch(html, /class="call-us"/);
});

test("appointment sheet: self check-in hint shows only when given, below the list", () => {
  assert.doesNotMatch(buildAppointmentSheetHtml(base), /class="hint"/);
  const html = buildAppointmentSheetHtml({ ...base, selfCheckInHint: "Al llegar, regístrese usted mismo." });
  assert.match(html, /<div class="hint">Al llegar, regístrese usted mismo\.<\/div>/);
  assert.ok(html.indexOf("</ol>") < html.indexOf('class="hint"'));
});

test("appointment sheet: everything from data is escaped", () => {
  const html = buildAppointmentSheetHtml({ ...base, patientName: "<b>x</b>", rows: [{ ...base.rows[0], service: "A & B" }] });
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(html, /A &amp; B/);
});

test("appointment sheet: zero page margin hides the browser's date/URL header; rows never split", () => {
  assert.match(APPOINTMENT_SHEET_CSS, /@page\{size:letter;margin:0\}/);
  assert.match(APPOINTMENT_SHEET_CSS, /li\.day\{[^}]*break-inside:avoid/);
});

const daysOf = (n: number, services = 1) =>
  Array.from({ length: n }, (_, d) =>
    Array.from({ length: services }, (_, s) => ({ ...base.rows[0], day: String(d + 1), dateLong: `day ${d + 1}`, service: `S${s}` })),
  ).flat();

test("appointment sheet: large type, then compact, then two columns, as the list grows", () => {
  assert.equal(sheetLayout(daysOf(12)), "roomy");
  assert.equal(sheetLayout(daysOf(16)), "compact");
  assert.equal(sheetLayout(daysOf(24)), "columns");
  const html = (n: number) => buildAppointmentSheetHtml({ ...base, rows: daysOf(n) });
  assert.match(html(12), /<body class="roomy">.*<ol>/);
  assert.match(html(16), /<body>.*<ol>/);
  assert.match(html(24), /<body>.*<ol class="cols">/);
  assert.match(APPOINTMENT_SHEET_CSS, /ol\.cols\{column-count:2/);
});

test("appointment sheet: the layout counts the therapies listed, not only the days", () => {
  assert.equal(sheetLayout(daysOf(12, 3)), "compact");
  assert.equal(sheetLayout(daysOf(16, 3)), "columns");
});

test("appointment sheet: a day's services, one under another, share its first time; a doctor's row keeps its own", () => {
  const r = base.rows[0];
  const rows = [
    { ...r, time: "8:00", service: "LÁSER" },
    { ...r, time: "8:00", service: "PEMF" },
    { ...r, time: "9:00", service: "EMTT" },
    { ...r, time: "9:00", service: "LÁSER" },
    { ...r, time: "8:00", service: "CONSULTA", doctor: "Dra. López" },
  ];
  const lines = dayLines(rows);
  assert.deepEqual(
    lines.map((l) => [l.time, l.services, l.doctor ?? null]),
    [
      ["8:00", ["LÁSER", "PEMF", "EMTT"], null],
      ["8:00", ["CONSULTA"], "Dra. López"],
    ],
  );
  // The input rows are not mutated.
  assert.equal(rows[0].service, "LÁSER");
});

test("appointment sheet: a heading opens each month, once; none without a month title", () => {
  const r = base.rows[0];
  const dec = { ...r, monthTitle: "diciembre de 2026" };
  const rows = [
    dec,
    { ...dec, day: "11", dateLong: "d11" },
    { ...r, day: "5", dateLong: "d5", month: "ene", monthTitle: "enero de 2027" },
  ];
  const html = buildAppointmentSheetHtml({ ...base, rows });
  assert.deepEqual(html.match(/<li class="month">[^<]*/g), ['<li class="month">diciembre de 2026', '<li class="month">enero de 2027']);
  assert.ok(html.indexOf("enero de 2027") < html.indexOf('<span class="dn">5</span>'));
  assert.doesNotMatch(buildAppointmentSheetHtml(base), /class="month"/);
  assert.match(APPOINTMENT_SHEET_CSS, /li\.month\{[^}]*break-after:avoid/);
});

test("appointment sheet: a second page keeps the paper's margin (the printer would cut the first line)", () => {
  assert.match(APPOINTMENT_SHEET_CSS, /body\{[^}]*[^-]box-decoration-break:clone/);
});
