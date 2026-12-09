import { test } from "node:test"
import assert from "node:assert/strict"

import {
  allToOne,
  displayedLines,
  mismatchOf,
  paidMethodsFirst,
  reimbursementPayload,
  splitAsPaid,
  splitGap,
} from "./refund-split.ts"

test("a lone line always carries the whole net; split lines keep what was typed", () => {
  assert.deepEqual(
    displayedLines([{ paymentMethodId: "v", amount: "" }], 1360),
    [{ paymentMethodId: "v", amount: "1360.00" }]
  )
  assert.deepEqual(displayedLines([{ paymentMethodId: "", amount: "9" }], -5), [
    { paymentMethodId: "", amount: "0.00" },
  ])
  const two = [
    { paymentMethodId: "v", amount: "680" },
    { paymentMethodId: "m", amount: "600" },
  ]
  assert.deepEqual(displayedLines(two, 1360), two)
})

test("the gap is to the cent, and zero with one line", () => {
  assert.equal(splitGap([{ paymentMethodId: "v", amount: "1" }], 1360), 0)
  assert.equal(
    splitGap(
      [
        { paymentMethodId: "v", amount: "680" },
        { paymentMethodId: "m", amount: "680" },
      ],
      1360
    ),
    0
  )
  assert.equal(
    splitGap(
      [
        { paymentMethodId: "v", amount: "0.1" },
        { paymentMethodId: "m", amount: "0.2" },
      ],
      0.3
    ),
    0
  )
  assert.equal(
    splitGap(
      [
        { paymentMethodId: "v", amount: "680" },
        { paymentMethodId: "m", amount: "600" },
      ],
      1360
    ),
    -80
  )
})

test("one line sends the old single method; several send reimbursements; none sends nothing", () => {
  assert.deepEqual(
    reimbursementPayload([{ paymentMethodId: "", amount: "5" }]),
    {}
  )
  assert.deepEqual(
    reimbursementPayload([{ paymentMethodId: "v", amount: "5" }]),
    {
      refundMethodId: "v",
    }
  )
  assert.deepEqual(
    reimbursementPayload([
      { paymentMethodId: "v", amount: "680.004" },
      { paymentMethodId: "", amount: "1" },
      { paymentMethodId: "m", amount: "680" },
    ]),
    {
      reimbursements: [
        { paymentMethodId: "v", amount: 680 },
        { paymentMethodId: "m", amount: 680 },
      ],
    }
  )
})

test("methods that paid the invoice come first, in the order they were used; reimbursements ignored", () => {
  const methods = [{ id: "cash" }, { id: "visa" }, { id: "mc" }, { id: "ath" }]
  const out = paidMethodsFirst(methods, [
    { paymentMethodId: "mc", type: "pago" },
    { paymentMethodId: "ath", type: "reembolso" },
    { paymentMethodId: "visa" },
    { paymentMethodId: "mc", type: "pago" },
  ])
  assert.deepEqual(
    out.map((m) => m.id),
    ["mc", "visa", "cash", "ath"]
  )
})

test("the mismatch comes with the created refund's id", () => {
  assert.equal(mismatchOf({ id: "r1" }), null)
  assert.equal(mismatchOf(null), null)
  assert.deepEqual(
    mismatchOf({
      id: "r1",
      reimbursementMismatch: { expected: 1360, received: 1280 },
    }),
    { refundId: "r1", expected: 1360, received: 1280 }
  )
})

test("«Como se pagó»: proportional to the payments per method, exact to the cent", () => {
  // Invoice 245726 (Bayamón): 900 MC + 900 Visa, refund 1360 → 680 + 680.
  assert.deepEqual(
    splitAsPaid(
      [
        { paymentMethodId: "mc", type: "pago", amount: 900 },
        { paymentMethodId: "visa", type: "pago", amount: 900 },
        { paymentMethodId: "mc", type: "reembolso", amount: 680 },
      ],
      1360
    ),
    [
      { paymentMethodId: "mc", amount: "680.00" },
      { paymentMethodId: "visa", amount: "680.00" },
    ]
  )
  // Thirds: the last line absorbs the remainder.
  const thirds = splitAsPaid(
    [
      { paymentMethodId: "a", amount: 10 },
      { paymentMethodId: "b", amount: 10 },
      { paymentMethodId: "c", amount: 10 },
    ],
    100
  )
  assert.deepEqual(
    thirds.map((l) => l.amount),
    ["33.33", "33.33", "33.34"]
  )
  // Same method twice is one line; one method → the whole net on one line.
  assert.deepEqual(
    splitAsPaid(
      [
        { paymentMethodId: "cash", amount: 5 },
        { paymentMethodId: "cash", amount: 5 },
      ],
      8
    ),
    [{ paymentMethodId: "cash", amount: "" }]
  )
  assert.deepEqual(splitAsPaid([], 8), [{ paymentMethodId: "", amount: "" }])
})

test("«Todo a una forma» keeps the first chosen method", () => {
  assert.deepEqual(
    allToOne([
      { paymentMethodId: "", amount: "1" },
      { paymentMethodId: "visa", amount: "2" },
    ]),
    [{ paymentMethodId: "visa", amount: "" }]
  )
  assert.deepEqual(allToOne([]), [{ paymentMethodId: "", amount: "" }])
})
