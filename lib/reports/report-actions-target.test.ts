import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// ReportActions.print() now toasts instead of silently doing nothing when `target.current` is
// null — but a ref that is never ATTACHED to anything still hits that exact branch forever, no
// matter how many times the user clicks. Kardex «resumen general» shipped with the «Imprimir»
// button rendered and its `target` ref never mounted anywhere in that screen (owner report,
// 30-nov-2026): this is the regression test for that bug class, not for the toast itself.
const ROOTS = ["app", "components"];

function listTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...listTsxFiles(full));
    else if (name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

export function unattachedTargets(source: string): string[] {
  const missing: string[] = [];
  const pattern = /<ReportActions\b[\s\S]*?target=\{(\w+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(source))) {
    const ref = m[1];
    if (!new RegExp(`ref=\\{${ref}\\}`).test(source)) missing.push(ref);
  }
  return missing;
}

test("every <ReportActions target={ref}> ref is attached to a DOM node in the same file", () => {
  const offenders: string[] = [];
  for (const root of ROOTS) {
    for (const file of listTsxFiles(root)) {
      const source = readFileSync(file, "utf8");
      if (!source.includes("<ReportActions")) continue;
      for (const ref of unattachedTargets(source)) {
        offenders.push(`${file}: target={${ref}} is never attached with ref={${ref}}`);
      }
    }
  }
  assert.deepEqual(offenders, [], offenders.join("\n"));
});

test("unattachedTargets: catches a ref that is never mounted", () => {
  assert.deepEqual(unattachedTargets(`<ReportActions target={printRef} />`), ["printRef"]);
});

test("unattachedTargets: a ref attached elsewhere in the file passes", () => {
  assert.deepEqual(unattachedTargets(`<div ref={printRef}><ReportActions target={printRef} /></div>`), []);
});
