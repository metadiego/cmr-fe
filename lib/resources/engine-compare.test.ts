import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { EXPECTED_KINDS, differencesQuery, engineSwitchSummary, kindKey, shouldPoll } from "./engine-compare.ts";

test("switch summary: never compared, a run not finished, or its surprises", () => {
  assert.deepEqual(engineSwitchSummary({ centerId: "c", latestRunId: null, surprises: null }), { key: "neverCompared", n: null, runId: null });
  assert.deepEqual(engineSwitchSummary({ centerId: "c", latestRunId: "r1", surprises: null }), { key: "notFinished", n: null, runId: "r1" });
  assert.deepEqual(engineSwitchSummary({ centerId: "c", latestRunId: "r1", surprises: 3 }), { key: "surprises", n: 3, runId: "r1" });
  assert.deepEqual(engineSwitchSummary({ centerId: "c", latestRunId: "r1", surprises: 0 }), { key: "surprises", n: 0, runId: "r1" });
});

test("switch summary reads odd params defensively (never a made-up 0)", () => {
  assert.deepEqual(engineSwitchSummary({}), { key: "neverCompared", n: null, runId: null });
  assert.deepEqual(engineSwitchSummary({ latestRunId: "r1", surprises: "3" }), { key: "notFinished", n: null, runId: "r1" });
});

test("a kind's label key: a–k, or surprise for none", () => {
  assert.equal(kindKey("c"), "resources.comparison.kind.c");
  assert.equal(kindKey(null), "resources.comparison.kind.surprise");
});

test("the run list refreshes while a run is running", () => {
  assert.equal(shouldPoll([{ status: "done" }, { status: "running" }]), true);
  assert.equal(shouldPoll([{ status: "done" }, { status: "interrupted" }]), false);
  assert.equal(shouldPoll([]), false);
});

test("differences query: only the filters given, page 1 and 50 by default, at most 200", () => {
  assert.equal(differencesQuery({}), "page=1&limit=50");
  assert.equal(differencesQuery({ expectedKind: "surprise", decidedBy: "pool", serviceId: "s", page: 3, limit: 500 }), "expectedKind=surprise&decidedBy=pool&serviceId=s&page=3&limit=200");
});

test("every expected kind, (k) included, has its long and short label in es and en", () => {
  assert.ok((EXPECTED_KINDS as readonly string[]).includes("k"));
  for (const lang of ["es", "en"]) {
    const m = JSON.parse(readFileSync(new URL(`../../messages/${lang}.json`, import.meta.url), "utf8"));
    for (const k of [...EXPECTED_KINDS, "surprise"]) {
      assert.ok(m.resources.comparison.kind[k], `${lang} resources.comparison.kind.${k}`);
      assert.ok(m.resources.comparison.kindShort[k], `${lang} resources.comparison.kindShort.${k}`);
    }
  }
});
