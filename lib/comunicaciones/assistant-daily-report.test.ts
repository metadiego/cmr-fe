import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ASSISTANT_REPORT_FILTER_ALL,
  assistantReportCsvRows,
  assistantReportHasScheduleUnknown,
  assistantReportMatchesFilter,
  assistantReportNoAnswerPercent,
  isValidAssistantReportRecipients,
  isValidQuickHangupSeconds,
} from "./assistant-daily-report.ts";
import type { AssistantReportCall } from "@/lib/api/callcenter-assistant-report";

test("assistantReportNoAnswerPercent: null stays null (not 0%)", () => {
  assert.equal(assistantReportNoAnswerPercent(null), null);
});

test("assistantReportNoAnswerPercent: a 0..1 fraction becomes a rounded whole percent", () => {
  assert.equal(assistantReportNoAnswerPercent(0.5), 50);
  assert.equal(assistantReportNoAnswerPercent(0.333), 33);
  assert.equal(assistantReportNoAnswerPercent(0), 0);
  assert.equal(assistantReportNoAnswerPercent(1), 100);
});

test("assistantReportHasScheduleUnknown: true only when a call has that reason", () => {
  assert.equal(assistantReportHasScheduleUnknown([{ reason: "direct" }, { reason: "holiday" }]), false);
  assert.equal(assistantReportHasScheduleUnknown([{ reason: "direct" }, { reason: "schedule_unknown" }]), true);
  assert.equal(assistantReportHasScheduleUnknown([]), false);
});

test("assistantReportMatchesFilter: ALL on both dimensions matches everything", () => {
  assert.equal(
    assistantReportMatchesFilter({ reason: "no_answer", result: "booked" }, ASSISTANT_REPORT_FILTER_ALL, ASSISTANT_REPORT_FILTER_ALL),
    true,
  );
});

test("assistantReportMatchesFilter: a reason filter excludes other reasons", () => {
  assert.equal(assistantReportMatchesFilter({ reason: "no_answer", result: "booked" }, "holiday", ASSISTANT_REPORT_FILTER_ALL), false);
  assert.equal(assistantReportMatchesFilter({ reason: "holiday", result: "booked" }, "holiday", ASSISTANT_REPORT_FILTER_ALL), true);
});

test("assistantReportMatchesFilter: both filters must match", () => {
  assert.equal(assistantReportMatchesFilter({ reason: "holiday", result: "booked" }, "holiday", "cancelled"), false);
  assert.equal(assistantReportMatchesFilter({ reason: "holiday", result: "booked" }, "holiday", "booked"), true);
});

test("isValidAssistantReportRecipients: empty list is valid (the feature can stay off)", () => {
  assert.equal(isValidAssistantReportRecipients([]), true);
});

test("isValidAssistantReportRecipients: rejects a malformed address", () => {
  assert.equal(isValidAssistantReportRecipients(["not-an-email"]), false);
  assert.equal(isValidAssistantReportRecipients(["person@example.com"]), true);
});

test("isValidAssistantReportRecipients: rejects more than 20", () => {
  const many = Array.from({ length: 21 }, (_, i) => `p${i}@example.com`);
  assert.equal(isValidAssistantReportRecipients(many), false);
  assert.equal(isValidAssistantReportRecipients(many.slice(0, 20)), true);
});

test("isValidQuickHangupSeconds: 1..120 whole numbers only", () => {
  assert.equal(isValidQuickHangupSeconds(0), false);
  assert.equal(isValidQuickHangupSeconds(1), true);
  assert.equal(isValidQuickHangupSeconds(120), true);
  assert.equal(isValidQuickHangupSeconds(121), false);
  assert.equal(isValidQuickHangupSeconds(5.5), false);
});

function call(partial: Partial<AssistantReportCall>): AssistantReportCall {
  return {
    callId: "c1",
    startedAt: "2026-12-27T14:00:00Z",
    callerNumber: "7875551234",
    patientId: null,
    patientName: null,
    medicalRecordNumber: null,
    line: "6404",
    channel: "facebook",
    reason: "direct",
    reasonLabelKey: "callcenter.assistantReport.reason.direct",
    secondsBeforeAssistant: 5,
    operatorsOnCall: 1,
    operatorsFree: 2,
    talkSeconds: 90,
    result: "booked",
    resultLabelKey: "callcenter.assistantReport.result.booked",
    appointmentId: null,
    summary: null,
    callerSaid: null,
    calledBack: null,
    ...partial,
  };
}

test("assistantReportCsvRows: header first, one row per call, calledBack blank when null", () => {
  const rows = assistantReportCsvRows([call({})]);
  assert.equal(rows[0][0], "startedAt");
  assert.equal(rows.length, 2);
  assert.equal(rows[1][1], "7875551234");
  assert.equal(rows[1][12], "");
});

test("assistantReportCsvRows: calledBack fills its two trailing columns", () => {
  const rows = assistantReportCsvRows([
    call({ calledBack: { extension: "201", staffName: "Maritza", minutesAfter: 7 } }),
  ]);
  assert.equal(rows[1][12], "Maritza");
  assert.equal(rows[1][13], 7);
});
