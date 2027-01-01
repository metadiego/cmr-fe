import type { AssistantQualityFlagCode } from "@/lib/api/callcenter-assistant-report";

/** A tool that failed is red: the appointment may have been lost. Every other check is amber. */
export function qualityFlagTone(code: AssistantQualityFlagCode): "danger" | "warning" {
  return code === "tool_error" ? "danger" : "warning";
}

/** The tooltip names the detail the flag carries, in the order the report shows it. */
export function qualityFlagDetail(flag: { code: AssistantQualityFlagCode } & Record<string, unknown>): {
  key: string;
  params: Record<string, string | number>;
} {
  switch (flag.code) {
    case "tool_error":
      return { key: "tool_error", params: { tool: String(flag.tool ?? ""), excerpt: String(flag.excerpt ?? "") } };
    case "no_callback_offered":
      return { key: "no_callback_offered", params: { callerTurns: Number(flag.callerTurns ?? 0) } };
    case "cut_off":
      return { key: "cut_off", params: { lastCallerText: String(flag.lastCallerText ?? "") } };
    case "promise_not_kept":
      return { key: "promise_not_kept", params: { promise: String(flag.promise ?? ""), tools: String(Array.isArray(flag.tools) ? flag.tools.join(", ") : "") } };
  }
}
