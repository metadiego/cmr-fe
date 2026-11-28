import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Every staff picker draws the «Others with this function» section through ONE piece,
// components/kit/staff-options.tsx (cmr-be PR 3 handoff §1.1). A picker that maps a staff list straight
// into <SelectItem>/<option> silently loses the section, so this scan fails on it.

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const KIT = "components/kit/staff-options.tsx";
const KIT_IMPORT = "@/components/kit/staff-options";

/** A staff list (by the names the codebase uses for one) mapped straight into an option. */
const STAFF_LIST_TO_OPTION =
  /\b(medicos|enfermeras|doctors|nurses|roster|staffOptions)\.map\(\s*\(?\s*\w+\s*\)?\s*=>\s*\(?\s*<(SelectItem|option)\b/;

/** Reads a source of staff options: the capacity rosters, or board options (`Opcion`, filled by `optionsSource`). */
const STAFF_SOURCE =
  /\b(listStaffByFunction|getMedicos|listMedicos|listPersonalPorCapacidad)\(|capacidad:\s*"|\bgetOpciones\b|\btype Opcion\b|\bOpcion\[\]/;
const RENDERS_OPTIONS = /<(SelectItem|option)\b/;

/**
 * Files that read a staff source and render options, but none of those options is a staff list. Each says
 * why; the list may only shrink.
 */
const NOT_A_STAFF_PICKER: Readonly<Record<string, string>> = {
  "components/agenda/dia-view.tsx": "passes the doctors to CitaModal (DoctorField); its own select is the center",
  "components/agenda/cita-modal.tsx": "passes the doctors to DoctorField; its own selects are center, type and time",
  "components/tablero/generic-board.tsx": "fetches board options and passes them to CeldaSelect; its own select is the center",
  "components/paneles/panel-secciones-admin.tsx": "`capacidad: \"\"` is a form field; its select lists capacity words, not people",
};

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) tsxFiles(rel, out);
    else if (e.name.endsWith(".tsx")) out.push(rel);
  }
  return out;
}
const FILES = ["components", "app"].flatMap((d) => tsxFiles(d)).filter((f) => f !== KIT);
const src = (f: string) => readFileSync(join(ROOT, f), "utf8");

test("the shared picker piece exists", () => {
  assert.ok(existsSync(join(ROOT, KIT)));
});

test("no file maps a staff list straight into <SelectItem>/<option> (use StaffSelectItems / StaffNativeOptions)", () => {
  const offenders = FILES.filter((f) => STAFF_LIST_TO_OPTION.test(src(f)));
  assert.deepEqual(offenders, []);
});

test("every file that reads a staff source and renders options imports the shared piece", () => {
  const offenders = FILES.filter((f) => {
    const s = src(f);
    return STAFF_SOURCE.test(s) && RENDERS_OPTIONS.test(s) && !s.includes(KIT_IMPORT) && !(f in NOT_A_STAFF_PICKER);
  });
  assert.deepEqual(offenders, []);
});

test("every exemption is still a file that reads a staff source and does not use the piece (else delete its line)", () => {
  const stale = Object.keys(NOT_A_STAFF_PICKER).filter((f) => {
    if (!existsSync(join(ROOT, f))) return true;
    const s = src(f);
    return !STAFF_SOURCE.test(s) || !RENDERS_OPTIONS.test(s) || s.includes(KIT_IMPORT);
  });
  assert.deepEqual(stale, []);
});

test("the staff-list pattern catches the shapes it must", () => {
  assert.ok(STAFF_LIST_TO_OPTION.test(`{medicos.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}`));
  assert.ok(STAFF_LIST_TO_OPTION.test(`{enfermeras.map((m) => (\n  <SelectItem key={m.id}`));
  assert.ok(STAFF_LIST_TO_OPTION.test(`{roster.map((p) => (\n <option key={p.id}`));
  assert.ok(!STAFF_LIST_TO_OPTION.test(`{centros.map((c) => <SelectItem key={c.id}`));
});

// Every staff picker lists ONE context's people (owner, 28-nov-2026): staff for a picker is read with
// `listStaffByFunction(fn, …)` (lib/api/personal.ts), whose `fn` is a typed function slug. Reading staff
// any other way from a screen needs a line here saying why; the list may only shrink.
const RAW_STAFF_READ = /\b(listPersonal|listPersonalAll|listPersonalPorCapacidad|getMedicos|listMedicos)\(/;

type Exemption = {
  kind: "not-a-picker" | "all-staff" | "board-column" | "owner-decision";
  reason: string;
};
const NOT_BY_FUNCTION: Readonly<Record<string, Exemption>> = {
  "app/(app)/configuration/staff/page.tsx": { kind: "not-a-picker", reason: "the staff list screen itself" },
  "components/change-log/change-log-screen.tsx": { kind: "all-staff", reason: "«who changed it» filter: anyone can change data" },
  "components/change-log/change-log-list.tsx": { kind: "not-a-picker", reason: "names of the log's actors" },
  "components/frontdesk/en-terapia-sin-asistir-banner.tsx": { kind: "not-a-picker", reason: "names of who left the sessions" },
  "components/paneles/panel-secciones-admin.tsx": { kind: "not-a-picker", reason: "reads the capability words, lists no people" },
  "components/configuracion/column-config-dialog.tsx": { kind: "not-a-picker", reason: "offers responsibilities for a column, not people" },
  "components/admin/invite-dialog.tsx": { kind: "all-staff", reason: "links a login to ANY staff record without one" },
  "components/configuracion/resources-config.tsx": {
    kind: "all-staff",
    reason: "a `person` resource can be anyone (doctor, nurse, technician); generic on purpose",
  },
  "components/agenda/tablero-dinamico.tsx": {
    kind: "board-column",
    reason: "the capacity comes from the board column (fd_enfermera → enfermera), resolved by the BE",
  },
  "components/facturacion/reassign-user-dialog.tsx": {
    kind: "owner-decision",
    reason: "the user of an invoice/refund/void: which function(s) (cashier, front_desk, billing?) is the owner's call",
  },
  "app/(app)/billing/invoices/[id]/page.tsx": {
    kind: "owner-decision",
    reason: "invoice seller (UsuarioDialog): which function(s) is the owner's call",
  },
  "app/(app)/billing/invoices/[id]/returns/[devId]/page.tsx": {
    kind: "owner-decision",
    reason: "refund «Atendido por»: which function(s) is the owner's call",
  },
};

test("screens read staff for pickers only by function (listStaffByFunction), or carry a reasoned exemption", () => {
  const offenders = FILES.filter((f) => RAW_STAFF_READ.test(src(f)) && !(f in NOT_BY_FUNCTION));
  assert.deepEqual(offenders, []);
});

test("every by-function exemption still reads staff the raw way (else delete its line)", () => {
  const stale = Object.keys(NOT_BY_FUNCTION).filter((f) => !existsSync(join(ROOT, f)) || !RAW_STAFF_READ.test(src(f)));
  assert.deepEqual(stale, []);
});
