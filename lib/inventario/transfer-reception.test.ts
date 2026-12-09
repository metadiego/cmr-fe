import { test } from "node:test"
import assert from "node:assert/strict"

import {
  checkReception,
  checkResolve,
  fullyReceived,
  lineMissing,
  lineProblem,
  receivePayload,
  released,
  resolvePayload,
} from "./transfer-reception.ts"

const items = [
  { id: "a", quantity: "10" },
  { id: "b", quantity: "4" },
]

test("a line starts fully received; missing = sent − received − rejected", () => {
  assert.deepEqual(fullyReceived("48"), {
    received: "48",
    rejected: "",
    reason: "",
  })
  assert.equal(
    lineMissing("10", { received: "7", rejected: "1", reason: "" }),
    2
  )
  assert.equal(
    lineMissing("10", { received: "10", rejected: "", reason: "" }),
    0
  )
  assert.equal(
    lineMissing("2.5", { received: "1,5", rejected: "", reason: "" }),
    1
  )
})

test("line problems: blank received, not a number, negative, over the sent quantity", () => {
  assert.equal(
    lineProblem("10", { received: "", rejected: "", reason: "" }),
    "required"
  )
  assert.equal(
    lineProblem("10", { received: "x", rejected: "", reason: "" }),
    "notNumber"
  )
  assert.equal(
    lineProblem("10", { received: "-1", rejected: "", reason: "" }),
    "negative"
  )
  assert.equal(
    lineProblem("10", { received: "8", rejected: "3", reason: "" }),
    "exceeds"
  )
  assert.equal(
    lineProblem("10", { received: "7", rejected: "3", reason: "" }),
    null
  )
})

test("everything received → recibida, nothing asked", () => {
  const c = checkReception(items, {}, "")
  assert.deepEqual(c, {
    problems: {},
    reasonMissing: [],
    shortfall: 0,
    noteMissing: false,
    outcome: "recibida",
  })
})

test("a rejection needs its reason and makes it partial", () => {
  const lines = { a: { received: "7", rejected: "3", reason: "" } }
  const c = checkReception(items, lines, "")
  assert.deepEqual(c.reasonMissing, ["a"])
  assert.equal(c.outcome, "recibida_parcial")
  assert.equal(c.noteMissing, false)
})

test("something missing asks for the observation note and ends en_observacion", () => {
  const lines = { b: { received: "2", rejected: "", reason: "" } }
  const c = checkReception(items, lines, "")
  assert.equal(c.shortfall, 2)
  assert.equal(c.noteMissing, true)
  assert.equal(c.outcome, "en_observacion")
  assert.equal(
    checkReception(items, lines, "faltan 2 cajas").noteMissing,
    false
  )
})

test("nothing received at all → rechazada", () => {
  const lines = {
    a: { received: "0", rejected: "10", reason: "rotos" },
    b: { received: "0", rejected: "4", reason: "rotos" },
  }
  assert.equal(checkReception(items, lines, "").outcome, "rechazada")
})

test("the receive body: every line, rejected only when > 0, the note only with a shortfall, never politicaRemanente", () => {
  const lines = {
    a: { received: "7", rejected: "3", reason: " llegaron rotos " },
    b: { received: "2", rejected: "", reason: "" },
  }
  assert.deepEqual(receivePayload(items, lines, " faltan 2 cajas "), {
    items: [
      {
        itemId: "a",
        receivedQuantity: 7,
        rejectedQuantity: 3,
        reason: "llegaron rotos",
      },
      { itemId: "b", receivedQuantity: 2 },
    ],
    observationNote: "faltan 2 cajas",
  })
  assert.deepEqual(receivePayload(items, {}, "ignored"), {
    items: [
      { itemId: "a", receivedQuantity: 10 },
      { itemId: "b", receivedQuantity: 4 },
    ],
  })
})

test("resolve: released = missing − late − lost; lost needs a reason; the note is required", () => {
  assert.equal(released("2", { late: "1", lost: "", reason: "" }), 1)
  const ritems = [
    { id: "a", missingQuantity: "0" },
    { id: "b", missingQuantity: "2" },
  ]
  const c = checkResolve(
    ritems,
    { b: { late: "1", lost: "1", reason: "" } },
    ""
  )
  assert.deepEqual(c.reasonMissing, ["b"])
  assert.equal(c.noteMissing, true)
  assert.deepEqual(
    checkResolve(ritems, { b: { late: "2", lost: "1", reason: "" } }, "x")
      .problems,
    { b: "exceeds" }
  )
})

test("resolve body: only lines with something typed; lost carries its reason", () => {
  const ritems = [
    { id: "a", missingQuantity: "3" },
    { id: "b", missingQuantity: "2" },
  ]
  assert.deepEqual(
    resolvePayload(
      ritems,
      { b: { late: "1", lost: "1", reason: " se rompió " } },
      " una apareció "
    ),
    {
      items: [
        {
          itemId: "b",
          lateReceivedQuantity: 1,
          lostQuantity: 1,
          reason: "se rompió",
        },
      ],
      resolutionNote: "una apareció",
    }
  )
})
