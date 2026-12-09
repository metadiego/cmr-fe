export type SelfCheckInSummaryKind = "medical" | "service" | "both";

// Owner, 01-dic-2026: the public /check-in page must NOT show therapy names, hours or the doctor —
// too much information confuses the patient. Just which KIND of thing they have today, collapsed to
// one of three sentences (and, after "Llegué", one of three confirmations) picked by the caller.
export function selfCheckInSummaryKind(items: readonly { kind: "medical" | "service" }[]): SelfCheckInSummaryKind | null {
  const hasMedical = items.some((i) => i.kind === "medical");
  const hasService = items.some((i) => i.kind === "service");
  if (hasMedical && hasService) return "both";
  if (hasMedical) return "medical";
  if (hasService) return "service";
  return null;
}
