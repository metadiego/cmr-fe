import { test } from "node:test";
import assert from "node:assert/strict";

import type { BookableService } from "../../api/frontdesk.ts";
import { pickableTherapies } from "./pickable-therapies.ts";

const services = [
  { id: "laser", name: "LÁSER", sortOrder: 1 },
  { id: "hbo", name: "CÁMARA HIPERBÁRICA", sortOrder: 2 },
  { id: "iv", name: "LÁSER INTRAVENOSO", sortOrder: 3 },
  { id: "pemf", name: "PEMF", sortOrder: 4 },
];
const row = (serviceId: string, purchased: number, used: number, booked: number): BookableService => {
  const pending = purchased - used;
  return { serviceId, purchased, used, pending, booked, bookable: Math.max(0, pending - booked), sources: [] };
};
// Front desk report, 29-dec-2026: only hyperbaric was listed, as "7 of 7".
const balance = new Map([row("laser", 12, 6, 6), row("hbo", 12, 5, 6), row("iv", 12, 7, 5)].map((r) => [r.serviceId, r]));

test("pickableTherapies: a fully booked therapy stays, marked, after the ones that can be added", () => {
  const list = pickableTherapies(services, balance, new Set(), []);
  assert.deepEqual(list.map((x) => [x.id, x.allBooked, x.bookable]), [
    ["hbo", false, 1],
    ["laser", true, 0],
    ["iv", true, 0],
  ]);
});

test("pickableTherapies: the balance says what was bought, not what is pending", () => {
  const hbo = pickableTherapies(services, balance, new Set(), []).find((x) => x.id === "hbo");
  assert.deepEqual(hbo?.balance, { purchased: 12, used: 5, booked: 6, toBook: 1 });
});

test("pickableTherapies: a therapy with no pending purchase is not listed", () => {
  assert.equal(pickableTherapies(services, balance, new Set(), []).some((x) => x.id === "pemf"), false);
});

test("pickableTherapies: minutes only for a planned leg, per area when charged per area", () => {
  const legs = [
    { serviceId: "laser", areas: 3, minutes: 45 },
    { serviceId: "hbo", areas: 1, minutes: 60 },
  ];
  const by = new Map(pickableTherapies(services, balance, new Set(["laser"]), legs).map((x) => [x.id, x]));
  assert.deepEqual([by.get("laser")?.perArea, by.get("laser")?.minutes], [true, 15]);
  assert.deepEqual([by.get("hbo")?.perArea, by.get("hbo")?.minutes], [false, 60]);
  assert.equal(by.get("iv")?.minutes, null);
});

test("pickableTherapies: the areas the visit was planned with, only when charged per area", () => {
  const legs = [
    { serviceId: "laser", areas: 3, minutes: 45 },
    { serviceId: "hbo", areas: 1, minutes: 60 },
  ];
  const by = new Map(pickableTherapies(services, balance, new Set(["laser", "iv"]), legs).map((x) => [x.id, x.plannedAreas]));
  assert.deepEqual([by.get("laser"), by.get("hbo"), by.get("iv")], [3, null, null]);
});
