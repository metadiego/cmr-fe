import { test } from "node:test";
import assert from "node:assert/strict";

import { qualityFlagDetail, qualityFlagTone } from "./assistant-quality.ts";

test("quality tone: a failed tool is red, every other check amber", () => {
  assert.equal(qualityFlagTone("tool_error"), "danger");
  assert.equal(qualityFlagTone("no_callback_offered"), "warning");
  assert.equal(qualityFlagTone("cut_off"), "warning");
  assert.equal(qualityFlagTone("promise_not_kept"), "warning");
});

test("quality detail: each code carries its own fields, promise tools joined", () => {
  assert.deepEqual(qualityFlagDetail({ code: "tool_error", tool: "ToolsAgendar", excerpt: "INTERNAL_ERROR" }), {
    key: "tool_error",
    params: { tool: "ToolsAgendar", excerpt: "INTERNAL_ERROR" },
  });
  assert.deepEqual(qualityFlagDetail({ code: "no_callback_offered", callerTurns: 4 }), {
    key: "no_callback_offered",
    params: { callerTurns: 4 },
  });
  assert.deepEqual(qualityFlagDetail({ code: "promise_not_kept", promise: "llamar", tools: ["A", "B"] }), {
    key: "promise_not_kept",
    params: { promise: "llamar", tools: "A, B" },
  });
});
