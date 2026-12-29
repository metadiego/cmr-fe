// The patient-facing appointment sheet printed after a booking or a move. It has its own layout (not
// the reports' letterhead): black and white only, because the front desks print it on mono printers,
// with the house logo in black. Every string arrives already translated and formatted; this module
// only lays it out and escapes it. Pure: tested in appointment-sheet.test.ts.

import { escapeHtml } from "../../reports/print-document.ts";

export interface AppointmentSheetRow {
  /** Date tile pieces: "miércoles" / "9" / "dic". */
  weekday: string;
  day: string;
  month: string;
  /** "miércoles, 9 de diciembre de 2026": groups the rows by day (not printed; the tile shows the date). */
  dateLong: string;
  /** "diciembre de 2026": opens a month in the list; the first day of each one prints it. */
  monthTitle?: string | null;
  time: string;
  service: string;
  doctor?: string | null;
  /** "Antes: mar, 24 nov · 9:00" for a moved appointment. */
  movedFrom?: string | null;
}

export interface AppointmentSheetInput {
  lang: string;
  logoUrl: string;
  center: { name: string; address?: string | null; phone?: string | null };
  heading: string;
  patientName: string;
  /** Already labelled: "Récord 1234". */
  record?: string | null;
  rows: AppointmentSheetRow[];
  /** Short self check-in reminder (handoff-hoja-de-citas-auto-registro), already translated — null when
   *  the center has self check-in off, or the patient's identifier field isn't known. */
  selfCheckInHint?: string | null;
  callUs?: string | null;
  printedOn: string;
}

// @page margin 0 makes Chrome and Safari drop their own header/footer (date, "about:blank", page
// count); the body padding is the real margin.
export const APPOINTMENT_SHEET_CSS = `
*{box-sizing:border-box}
@page{size:letter;margin:0}
html,body{margin:0;background:#fff;color:#000}
body{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;font-size:11px;line-height:1.3;padding:12mm 15mm;-webkit-box-decoration-break:clone;box-decoration-break:clone;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-ligatures:none}
.num,.time{font-variant-numeric:tabular-nums}
header{display:flex;align-items:center;justify-content:space-between;gap:20px;padding-bottom:10px;border-bottom:1.5px solid #000}
.logo{height:15mm;width:auto}
.center{text-align:right}
.center-name{font-size:14px;font-weight:700}
.center-line{margin-top:2px;color:#333;font-size:11px}
.patient{margin:14px 0 6px;display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 10px}
.heading{width:100%;font-size:20px;font-weight:700;letter-spacing:-.2px}
.patient-name{font-size:14px;font-weight:600}
.record{font-size:12px;color:#444}
ol{list-style:none;margin:0;padding:0}
ol.cols{column-count:2;column-gap:10mm;column-rule:1px solid #ccc}
li.month{padding:9px 0 3px;border-bottom:1px solid #000;font-size:11px;font-weight:700;break-inside:avoid;break-after:avoid;page-break-after:avoid}
li.month::first-letter{text-transform:uppercase}
li.day{display:flex;align-items:center;gap:12px;padding:4px 0;border-bottom:1px solid #ccc;break-inside:avoid;page-break-inside:avoid}
.tile{width:26mm;flex:none;display:grid;grid-template-columns:8mm 1fr;align-items:center;column-gap:6px;white-space:nowrap}
.tile .dn{grid-column:1;grid-row:1/3;text-align:right;font-size:18px;font-weight:700;line-height:1}
.tile .wd,.tile .mo{grid-column:2;font-size:10px;line-height:1.15}
.tile .wd{align-self:end;font-weight:600}
.tile .mo{align-self:start;color:#444}
.entries{flex:1;min-width:0}
.appt{display:flex;align-items:baseline;gap:10px}
.appt+.appt{margin-top:3px}
.time{width:19mm;flex:none;font-size:12px;font-weight:700;white-space:nowrap}
.what{flex:1;min-width:0}
.service{font-size:11px;font-weight:500;text-transform:uppercase}
.doctor,.moved{font-size:10px;color:#444}
.call-us{margin-top:14px;padding:8px 12px;border:1px solid #000;border-radius:6px;font-size:12px;font-weight:600;break-inside:avoid}
.hint{margin-top:14px;padding:7px 12px;border:1px solid #bbb;border-radius:6px;font-size:10.5px;color:#222;break-inside:avoid}
.hint+.call-us{margin-top:8px}
.cols li.day{gap:7px;padding:3px 0}
.cols .tile{width:21mm;grid-template-columns:6mm 1fr;column-gap:5px}
.cols .tile .dn{font-size:16px}
.cols .tile .wd,.cols .tile .mo{font-size:9px}
.cols .appt{gap:6px}
.cols .time{width:16mm;font-size:10.5px}
.cols .service{font-size:9.5px;line-height:1.25}
footer{margin-top:10px;font-size:9px;color:#555}
.roomy .heading{font-size:26px}
.roomy .patient{margin:20px 0 8px;gap:4px 12px}
.roomy .patient-name{font-size:17px}
.roomy .record{font-size:14px}
.roomy li.month{padding:16px 0 5px;font-size:14px}
.roomy li.day{gap:18px;padding:9px 0}
.roomy .tile{width:34mm;grid-template-columns:10mm 1fr;column-gap:9px}
.roomy .tile .dn{font-size:27px}
.roomy .tile .wd,.roomy .tile .mo{font-size:12.5px}
.roomy .time{width:26mm;font-size:16px}
.roomy .service{font-size:14px}
.roomy .doctor,.roomy .moved{margin-top:1px;font-size:12.5px}
.roomy .call-us{margin-top:22px;padding:11px 15px;font-size:15px}
.roomy .hint{margin-top:22px;padding:10px 15px;font-size:12.5px}
.roomy .hint+.call-us{margin-top:10px}
`;

const div = (cls: string, text: string | null | undefined) => (text ? `<div class="${cls}">${escapeHtml(text)}</div>` : "");

function apptHtml(r: AppointmentSheetRow): string {
  const what = `<div class="what">${div("service", r.service)}${div("doctor", r.doctor)}${div("moved", r.movedFrom)}</div>`;
  return `<div class="appt"><div class="time">${escapeHtml(r.time)}</div>${what}</div>`;
}

/**
 * The lines a day prints. All of a day's services go on ONE line at the day's first time (owner,
 * 05-dic-2026): once the patient is in, staff rotate them through every area, so a second time on the
 * same day would only make them wait for nothing. A service already listed that day is not repeated.
 * A row with a doctor (a consult) or a moved-from note keeps its own line and time, so that detail stays
 * next to what it belongs to. The rows arrive sorted by time, so the first service is the earliest.
 */
export function dayLines(rows: AppointmentSheetRow[]): AppointmentSheetRow[] {
  const lines: AppointmentSheetRow[] = [];
  let services: AppointmentSheetRow | undefined;
  const listed = new Set<string>();
  for (const r of rows) {
    if (r.doctor || r.movedFrom) {
      lines.push({ ...r });
      continue;
    }
    if (listed.has(r.service)) continue;
    listed.add(r.service);
    if (services) services.service = `${services.service}, ${r.service}`;
    else lines.push((services = { ...r }));
  }
  return lines;
}

/** One block per day: the date (a big day number beside its weekday and month) once, then each line of that day. */
function dayHtml(rows: AppointmentSheetRow[]): string {
  const r = rows[0];
  const tile = `<div class="tile num"><span class="wd">${escapeHtml(r.weekday)}</span><span class="dn">${escapeHtml(r.day)}</span><span class="mo">${escapeHtml(r.month)}</span></div>`;
  return `<li class="day">${tile}<div class="entries">${dayLines(rows).map(apptHtml).join("")}</div></li>`;
}

/** Consecutive rows of the same day, together (the rows arrive sorted by day and time). */
function byDay(rows: AppointmentSheetRow[]): AppointmentSheetRow[][] {
  const days: AppointmentSheetRow[][] = [];
  for (const r of rows) {
    const last = days[days.length - 1];
    if (last && last[0].dateLong === r.dateLong) last.push(r);
    else days.push([r]);
  }
  return days;
}

/** More printed lines than this (after joining same-time services) and the list goes in two columns. */
export const TWO_COLUMNS_FROM = 18;

/** Up to this many printed lines the sheet uses large type (patients read it at home); more go compact. */
export const ROOMY_UP_TO = 12;

/** The days in order, a heading before the first one of each month. */
function listHtml(days: AppointmentSheetRow[][]): string {
  let month: string | null | undefined;
  return days
    .map((d) => {
      const title = d[0].monthTitle;
      const opens = title && title !== month ? `<li class="month">${escapeHtml(title)}</li>` : "";
      month = title;
      return opens + dayHtml(d);
    })
    .join("");
}

/** A complete HTML document for its own print window. */
export function buildAppointmentSheetHtml(p: AppointmentSheetInput): string {
  const header = `<header><img class="logo" src="${escapeHtml(p.logoUrl)}" alt=""><div class="center">${div("center-name", p.center.name)}${div("center-line", p.center.address)}${div("center-line", p.center.phone)}</div></header>`;
  const patient = `<section class="patient">${div("heading", p.heading)}${div("patient-name", p.patientName)}${div("record", p.record)}</section>`;
  const days = byDay(p.rows);
  // A long list flows into two columns, so a long treatment fits on one sheet. Counted in printed
  // lines, not days: eleven days of five sessions each is a long list.
  const lines = days.reduce((n, d) => n + dayLines(d).length, 0);
  const list = `<ol${lines > TWO_COLUMNS_FROM ? ' class="cols"' : ""}>${listHtml(days)}</ol>`;
  const body = `${header}${patient}${list}${div("hint", p.selfCheckInHint)}${div("call-us", p.callUs)}<footer>${escapeHtml(p.printedOn)}</footer>`;
  return `<!doctype html><html lang="${escapeHtml(p.lang)}"><head><meta charset="utf-8"><title>${escapeHtml(p.center.name)}</title><style>${APPOINTMENT_SHEET_CSS}</style></head><body${lines <= ROOMY_UP_TO ? ' class="roomy"' : ""}>${body}</body></html>`;
}
