import assert from "node:assert/strict"
import { test } from "node:test"

import { createRefreshGate } from "./refresh-gate.ts"

// docs/specs/patient-desk-live-refresh.md: one reload at a time, one more if asked meanwhile.
const gateAt = () => {
  const clock = { t: 0 }
  return { clock, gate: createRefreshGate({ now: () => clock.t }) }
}

test("idle: a request starts now", () => {
  assert.equal(gateAt().gate.request(), true)
})

test("five requests during a load run once more", () => {
  const { gate } = gateAt()
  const first = gate.started()
  for (let i = 0; i < 5; i++) assert.equal(gate.request(), false)
  assert.equal(gate.settled(first), true)
  assert.equal(gate.settled(gate.started()), false)
})

test("a settled load with nothing queued does not run again", () => {
  const { gate } = gateAt()
  assert.equal(gate.settled(gate.started()), false)
  assert.equal(gate.request(), true)
})

test("a load older than 10 s does not hold others", () => {
  const { gate, clock } = gateAt()
  gate.started()
  clock.t = 9_999
  assert.equal(gate.request(), false)
  clock.t = 10_000
  assert.equal(gate.request(), true)
})

test("an old load settling late changes nothing", () => {
  const { gate } = gateAt()
  const old = gate.started()
  gate.started()
  assert.equal(gate.settled(old), false)
  assert.equal(gate.request(), false)
})

test("asked during a load that never answers: it is due once the load is stale", () => {
  const { gate } = gateAt()
  const hung = gate.started()
  assert.equal(gate.overdue(hung), false) // nobody asked
  gate.request()
  assert.equal(gate.overdue(hung), true)
  gate.started()
  assert.equal(gate.overdue(hung), false) // superseded
})

test("a load that ended is never overdue", () => {
  const { gate } = gateAt()
  const token = gate.started()
  gate.request()
  gate.settled(token)
  assert.equal(gate.overdue(token), false)
})
