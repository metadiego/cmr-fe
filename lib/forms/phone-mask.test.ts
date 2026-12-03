import { test } from "node:test";
import assert from "node:assert/strict";

import { phoneDigits, formatPhoneMask, phoneMaskCursor } from "./phone-mask.ts";

test("phoneDigits keeps only digits", () => {
  assert.equal(phoneDigits("(787) 555-1234"), "7875551234");
});
test("phoneDigits drops a US leading 1 on 11 digits", () => {
  assert.equal(phoneDigits("+1 787 555 1234"), "7875551234");
});
test("phoneDigits caps at 10 digits", () => {
  assert.equal(phoneDigits("78755512349999"), "7875551234");
});
test("phoneDigits does not touch a non-1 leading digit at 11", () => {
  assert.equal(phoneDigits("27875551234"), "2787555123");
});

test("formatPhoneMask leaves fewer than 4 digits bare", () => {
  assert.equal(formatPhoneMask("787"), "787");
});
test("formatPhoneMask dashes after the 3rd digit", () => {
  assert.equal(formatPhoneMask("7875"), "787-5");
});
test("formatPhoneMask dashes after the 3rd and 6th digit", () => {
  assert.equal(formatPhoneMask("7875551234"), "787-555-1234");
});
test("formatPhoneMask is stable on an empty string", () => {
  assert.equal(formatPhoneMask(""), "");
});

test("phoneMaskCursor lands right after the Nth digit", () => {
  assert.equal(phoneMaskCursor("787-555-1234", 3), 3);
  assert.equal(phoneMaskCursor("787-555-1234", 4), 5);
  assert.equal(phoneMaskCursor("787-555-1234", 10), 12);
});
test("phoneMaskCursor at 0 is the start", () => {
  assert.equal(phoneMaskCursor("787-555-1234", 0), 0);
});
test("phoneMaskCursor past the last digit is the end", () => {
  assert.equal(phoneMaskCursor("787-555-1234", 99), 12);
});
