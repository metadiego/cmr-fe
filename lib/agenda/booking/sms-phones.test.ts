import { test } from "node:test"
import assert from "node:assert/strict"

import { ownPhoneToCertify, parseSmsPhones } from "./sms-phones.ts"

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

test("own phone: the first number typed is the one the checkbox certifies", () => {
  assert.equal(ownPhoneToCertify(["787-555-1234", "939 111 2222"], "7867202377"), "787-555-1234");
});

test("own phone: nothing typed certifies the number on file; neither → nothing to certify", () => {
  assert.equal(ownPhoneToCertify([], " 7867202377 "), "7867202377");
  assert.equal(ownPhoneToCertify([], null), null);
});
