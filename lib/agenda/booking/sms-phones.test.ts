import { test } from "node:test"
import assert from "node:assert/strict"

import { parseSmsPhones, qrPhoneUpdate } from "./sms-phones.ts"

test("sms phones: one number stays one number", () => {
  assert.deepEqual(parseSmsPhones(" 7867202377 "), ["7867202377"])
})

test("sms phones: several numbers split by comma or semicolon, empty pieces dropped", () => {
  assert.deepEqual(
    parseSmsPhones("7867202377, 787-555-1234;; ,939 111 2222,"),
    ["7867202377", "787-555-1234", "939 111 2222"]
  )
})

test("sms phones: the same number written twice is sent once", () => {
  assert.deepEqual(parseSmsPhones("787-555-1234, (787) 555 1234"), [
    "787-555-1234",
  ])
})

test("sms phones: nothing typed is no numbers", () => {
  assert.deepEqual(parseSmsPhones(" , "), [])
})

test("qr phone: the first number typed becomes the main phone, preference back to principal", () => {
  assert.deepEqual(qrPhoneUpdate(["787-555-1234", "939 111 2222"]), { phone: "787-555-1234", preferredPhone: "principal" });
});

test("qr phone: nothing typed saves nothing", () => {
  assert.equal(qrPhoneUpdate([]), null);
});
