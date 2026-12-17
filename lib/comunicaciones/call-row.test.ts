import { test } from "node:test"
import assert from "node:assert/strict"

import { callFromApi, extensionDisplay } from "./call-row.ts"

const base: {
  id: string
  extension: string
  lineNumber: string | null
  direction?: unknown
  address?: unknown
} = {
  id: "c1",
  extension: "2250",
  lineNumber: "7877807575",
}

test("callFromApi: v2 sends the call's direction as `address` (cmr-be api-ingles map); it lands in `direction`", () => {
  assert.equal(
    callFromApi({ ...base, address: "saliente" }).direction,
    "saliente"
  )
})

test("callFromApi: a `direction` the API sends itself wins over `address`", () => {
  assert.equal(
    callFromApi({ ...base, direction: "entrante", address: "saliente" })
      .direction,
    "entrante"
  )
})

test("callFromApi: anything but the three real directions is null, never shown raw", () => {
  assert.equal(callFromApi({ ...base, address: "facebook" }).direction, null)
  assert.equal(callFromApi({ ...base }).direction, null)
})

test("callFromApi: keeps every other field and a null line stays null", () => {
  const row = callFromApi({ ...base, lineNumber: null, address: "interna" })
  assert.equal(row.id, "c1")
  assert.equal(row.extension, "2250")
  assert.equal(row.lineNumber, null)
})

test("extensionDisplay: a switchboard trunk (trunk_5) is named in the user's language", () => {
  const t = (key: string, values?: Record<string, string>) =>
    key === "callcenter.trunk" ? `Troncal ${values?.number}` : key
  assert.equal(extensionDisplay("trunk_5", t), "Troncal 5")
})

test("extensionDisplay: an ordinary extension passes through; none is a muted dash", () => {
  const t = (key: string) => key
  assert.equal(extensionDisplay("2250", t), "2250")
  assert.equal(extensionDisplay(null, t), "—")
})
