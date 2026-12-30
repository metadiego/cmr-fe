import { test } from "node:test"
import assert from "node:assert/strict"

import { ApiError } from "../api/types.ts"
import {
  POSSIBLE_SAME_PERSON,
  chartAlreadyThere,
  decisionFor,
  possibleCharts,
  withSamePersonQuestion,
} from "./same-person-question.ts"
import type { SamePersonDecision } from "../api/patient-center-transfer.ts"

const refusal = (ids: string[], code: string = POSSIBLE_SAME_PERSON) =>
  Object.assign(Object.create(ApiError.prototype), {
    status: 409,
    code,
    message: code,
    data: { charts: ids.map((id) => ({ id })) },
  }) as ApiError

test("possibleCharts: only this conflict, and only with charts to show", () => {
  assert.equal(possibleCharts(null), null)
  assert.equal(possibleCharts({ code: "PATIENT_DUPLICATE_CHARTS_IN_CENTER", charts: [{ id: "a" }] }), null)
  assert.equal(possibleCharts({ code: POSSIBLE_SAME_PERSON, charts: [] }), null)
  assert.deepEqual(possibleCharts({ code: POSSIBLE_SAME_PERSON, charts: [{ id: "a" }] }), [{ id: "a" }])
})

test("decisionFor: one chart, or none of them (adding to the ones already ruled out)", () => {
  assert.deepEqual(decisionFor([{ id: "a" }, { id: "b" }], "b"), { samePersonId: "b" })
  assert.deepEqual(decisionFor([{ id: "a" }, { id: "b" }], null, { otherPersonIds: ["b", "z"] }), {
    otherPersonIds: ["b", "z", "a"],
  })
})

test("no conflict: runs once, nobody is asked", async () => {
  let asked = 0
  const out = await withSamePersonQuestion(
    async (d) => ({ d }),
    async () => (asked++, null)
  )
  assert.deepEqual(out, { d: undefined })
  assert.equal(asked, 0)
})

test("asks and repeats the move with the answer, again if a new chart appears", async () => {
  const sent: (SamePersonDecision | undefined)[] = []
  const out = await withSamePersonQuestion(
    async (d) => {
      sent.push(d)
      if (sent.length === 1) throw refusal(["a"])
      if (sent.length === 2) throw refusal(["b"])
      return "moved"
    },
    async () => null
  )
  assert.equal(out, "moved")
  assert.deepEqual(sent, [undefined, { otherPersonIds: ["a"] }, { otherPersonIds: ["a", "b"] }])
})

test("closing the question moves nothing", async () => {
  let runs = 0
  const out = await withSamePersonQuestion(
    async () => {
      runs++
      throw refusal(["a"])
    },
    async () => undefined
  )
  assert.equal(out, null)
  assert.equal(runs, 1)
})

test("another error, or charts the user may not see, is thrown without asking", async () => {
  for (const err of [refusal(["a"], "OTHER"), refusal([]), new Error("net")])
    await assert.rejects(
      withSamePersonQuestion(
        () => Promise.reject(err),
        () => assert.fail("asked")
      ),
      (e) => e === err
    )
})

test("chartAlreadyThere: the chart of «nothing to move», else null", () => {
  const nothing = Object.assign(refusal([], "PATIENT_MOVE_NOTHING"), { status: 400, data: { chartId: "c" } })
  assert.equal(chartAlreadyThere(nothing), "c")
  assert.equal(chartAlreadyThere(refusal(["a"])), null)
  assert.equal(chartAlreadyThere(new Error("x")), null)
})

test("a chart someone already said is another person: the question says which one", async () => {
  const seen: (string | null)[] = []
  const contested = Object.assign(refusal(["a"]), {
    data: { charts: [{ id: "a" }], saidDifferentId: "a" },
  })
  const errors = [refusal(["a"]), contested]
  const out = await withSamePersonQuestion(
    async () => {
      const err = errors.shift()
      if (err) throw err
      return "moved"
    },
    async (_charts, saidDifferentId) => {
      seen.push(saidDifferentId)
      return saidDifferentId ? null : "a"
    }
  )
  assert.equal(out, "moved")
  assert.deepEqual(seen, [null, "a"])
})
