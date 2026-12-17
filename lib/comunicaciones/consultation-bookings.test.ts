import { test } from "node:test";
import assert from "node:assert/strict";

import { consultationCounters, sortByRank } from "./consultation-bookings.ts";

const total = {
  booked: 678, arrived: 289, attended: 259, noShow: 157, cancelled: 217,
  newPatients: { booked: 463, arrived: 180, attended: 178 },
  followUps: { booked: 215, arrived: 109, attended: 81 },
};

test("consultationCounters: nine counters, percent over the total booked", () => {
  const c = consultationCounters(total);
  assert.equal(c.length, 9);
  assert.deepEqual(c[0], { group: "all", step: "booked", value: 678, percent: 100 });
  assert.deepEqual(c[1], { group: "all", step: "arrived", value: 289, percent: 43 });
  assert.deepEqual(c[5], { group: "newPatients", step: "attended", value: 178, percent: 26 });
  assert.deepEqual(c[8], { group: "followUps", step: "attended", value: 81, percent: 12 });
});

test("consultationCounters: nothing booked shows no percent", () => {
  const zero = { booked: 0, arrived: 0, attended: 0, noShow: 0, cancelled: 0, newPatients: { booked: 0, arrived: 0, attended: 0 }, followUps: { booked: 0, arrived: 0, attended: 0 } };
  assert.ok(consultationCounters(zero).every((x) => x.percent === null));
});

test("sortByRank: by rank, ties by name, unranked last", () => {
  const row = (staffName: string, rank?: number) => ({ ...total, staffId: staffName, staffName, rank });
  const out = sortByRank([row("Zoe", 2), row("Ana"), row("Bea", 1), row("Al", 2)]).map((r) => r.staffName);
  assert.deepEqual(out, ["Bea", "Al", "Zoe", "Ana"]);
});
