import { test } from "node:test"
import assert from "node:assert/strict"

import { historyLines, unnamedActors } from "./booking-history.ts"

const ev = (p: Partial<Parameters<typeof historyLines>[0][number]>) => ({
  id: "e",
  type: "creada",
  actorId: null,
  reason: null,
  createdAt: "2026-11-27T16:25:24Z",
  ...p,
})

test("only actors without a name are looked up, once each", () => {
  assert.deepEqual(
    unnamedActors([
      ev({ actorId: "a", actorNombre: "Yadira Feliciano" }),
      ev({ actorId: "b" }),
      ev({ actorId: "b", actorNombre: " " }),
      ev({ actorId: null }),
    ]),
    ["b"]
  )
})

test("oldest first, the BE's name before the looked-up one, null when nobody is known", () => {
  const lines = historyLines(
    [
      ev({
        id: "2",
        type: "confirmada",
        actorId: "b",
        createdAt: "2026-11-28T10:00:00Z",
        reason: "  ",
      }),
      ev({ id: "1", actorId: "a", actorNombre: "Yadira Feliciano" }),
      ev({
        id: "3",
        type: "reprogramada",
        actorId: "z",
        createdAt: "2026-11-29T10:00:00Z",
        reason: "pidió otro día",
      }),
    ],
    new Map([["b", "Sheila"]])
  )
  assert.deepEqual(
    lines.map((l) => [l.id, l.type, l.actor, l.reason]),
    [
      ["1", "creada", "Yadira Feliciano", null],
      ["2", "confirmada", "Sheila", null],
      ["3", "reprogramada", null, "pidió otro día"],
    ]
  )
})
