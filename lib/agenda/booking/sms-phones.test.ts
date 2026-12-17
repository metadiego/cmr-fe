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

// The stored list (a save of `phones` replaces it whole, so every stored number is sent back).
const stored = [
  { id: "a", number: "+17875550000", label: "mobile" as const, whatsapp: true, primary: true },
  { id: "b", number: "+17875552000", label: "home" as const, whatsapp: false, primary: false },
];

test("qr phone: the first number typed becomes the primary; every stored number is kept", () => {
  assert.deepEqual(qrPhoneUpdate(["787-555-1234", "939 111 2222"], stored), {
    phones: [
      { number: "787-555-1234", label: null, whatsapp: false, primary: true },
      { number: "+17875550000", label: "mobile", whatsapp: true, primary: false },
      { number: "+17875552000", label: "home", whatsapp: false, primary: false },
    ],
  });
});

test("qr phone: a number already on file is made primary, not added twice", () => {
  assert.deepEqual(qrPhoneUpdate(["(787) 555-2000"], stored), {
    phones: [
      { number: "+17875550000", label: "mobile", whatsapp: true, primary: false },
      { number: "+17875552000", label: "home", whatsapp: false, primary: true },
    ],
  });
});

test("qr phone: a patient with no phones gets the typed one", () => {
  assert.deepEqual(qrPhoneUpdate(["7875551234"], []), {
    phones: [{ number: "7875551234", label: null, whatsapp: false, primary: true }],
  });
});

test("qr phone: nothing typed saves nothing", () => {
  assert.equal(qrPhoneUpdate([], stored), null);
});
