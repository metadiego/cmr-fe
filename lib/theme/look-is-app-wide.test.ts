import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// The look and the board layout are the whole app's (docs/specs/app-wide-look.md). These calls saved
// them per person, or over everyone for a while: none may come back.
const GONE = ["/board/customize", "/preferences/override", "tablero:density", "reportColumns", "centroBloqueado"];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    // schema.d.ts is generated from the BE.
    return /\.tsx?$/.test(e.name) && !/\.test\.ts$|\.d\.ts$/.test(e.name) ? [path] : [];
  });
}

test("nothing saves a look or a layout for one person", () => {
  const files = ["app", "components", "hooks", "lib"].flatMap(sources);
  assert.ok(files.length > 500, "the scan reads the whole app");
  const found = files.flatMap((f) => {
    const src = readFileSync(f, "utf8");
    return GONE.filter((g) => src.includes(g)).map((g) => `${f}: ${g}`);
  });
  assert.deepEqual(found, []);
});
