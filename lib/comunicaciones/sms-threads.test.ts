import { test } from "node:test";
import assert from "node:assert/strict";

import type { SmsMessage } from "../api/callcenter-sms.ts";
import { groupSmsThreads } from "./sms-threads.ts";

const msg = (over: Partial<SmsMessage>): SmsMessage => ({
  id: "m",
  source: "conversation",
  direction: "outbound",
  number: "+17875550001",
  body: "hola",
  author: "assistant",
  status: "sent",
  at: "2027-01-01T12:00:00Z",
  callId: null,
  patientId: null,
  patientName: null,
  ...over,
});

test("sms threads: one per number, oldest first inside, most recent thread first", () => {
  const threads = groupSmsThreads([
    msg({ id: "b", number: "+1A", at: "2027-01-01T13:00:00Z", body: "segundo" }),
    msg({ id: "a", number: "+1A", at: "2027-01-01T12:00:00Z", body: "primero" }),
    msg({ id: "c", number: "+1B", at: "2027-01-01T14:00:00Z", body: "otro" }),
  ]);
  assert.deepEqual(threads.map((t) => t.number), ["+1B", "+1A"]);
  assert.deepEqual(threads[1].messages.map((m) => m.id), ["a", "b"]);
  assert.equal(threads[1].last.body, "segundo");
});

test("sms threads: needsAction when the person wrote last, not when we did", () => {
  const threads = groupSmsThreads([
    msg({ id: "1", number: "+1A", author: "caller", direction: "inbound", at: "2027-01-01T12:00:00Z" }),
    msg({ id: "2", number: "+1B", author: "caller", direction: "inbound", at: "2027-01-01T12:00:00Z" }),
    msg({ id: "3", number: "+1B", author: "assistant", at: "2027-01-01T12:30:00Z" }),
  ]);
  const byNumber = Object.fromEntries(threads.map((t) => [t.number, t.needsAction]));
  assert.equal(byNumber["+1A"], true);
  assert.equal(byNumber["+1B"], false);
});

test("sms threads: patient name taken from any message of the thread, null when none has one", () => {
  const named = groupSmsThreads([
    msg({ id: "1", number: "+1A", patientName: null }),
    msg({ id: "2", number: "+1A", patientName: "Cristal Maldonado", at: "2027-01-01T13:00:00Z" }),
  ]);
  assert.equal(named[0].patientName, "Cristal Maldonado");
  assert.equal(groupSmsThreads([msg({ number: "+1C" })])[0].patientName, null);
  assert.deepEqual(groupSmsThreads([]), []);
});
