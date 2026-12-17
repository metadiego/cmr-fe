// Pure logic of the engine comparison and switch (handoff
// docs/specs/therapy-availability-compare-and-switch-handoff.md). Tested in engine-compare.test.ts.

export type SwitchSummary =
  | { key: "neverCompared"; n: null; runId: null }
  | { key: "notFinished"; n: null; runId: string }
  | { key: "surprises"; n: number; runId: string };

/**
 * What the 428 of a switch to `new` says: params { latestRunId, surprises }. `surprises` is null when
 * the center never ran a comparison OR its latest run is not done: a running run never reads as «0».
 */
export function engineSwitchSummary(params: Record<string, unknown>): SwitchSummary {
  const runId = typeof params.latestRunId === "string" && params.latestRunId ? params.latestRunId : null;
  if (!runId) return { key: "neverCompared", n: null, runId: null };
  if (typeof params.surprises !== "number") return { key: "notFinished", n: null, runId };
  return { key: "surprises", n: params.surprises, runId };
}

/** The expected kinds a difference may carry (cmr-be EXPECTED_KINDS plus the train-only h and i). */
export const EXPECTED_KINDS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"] as const;

/** The label of an expected kind (a–k), or of a surprise (no kind). */
export function kindKey(kind: string | null): string {
  return `resources.comparison.kind.${kind ?? "surprise"}`;
}

/** The run list refreshes every few seconds while one is running. */
export function shouldPoll(runs: readonly { status: string }[]): boolean {
  return runs.some((r) => r.status === "running");
}

export interface DifferencesQuery {
  expectedKind?: string;
  decidedBy?: string;
  serviceId?: string;
  page?: number;
  limit?: number;
}

/** Query string of GET …/comparisons/:id/differences: page 1 and 50 rows by default, 200 at most. */
export function differencesQuery(f: DifferencesQuery): string {
  const sp = new URLSearchParams();
  if (f.expectedKind) sp.set("expectedKind", f.expectedKind);
  if (f.decidedBy) sp.set("decidedBy", f.decidedBy);
  if (f.serviceId) sp.set("serviceId", f.serviceId);
  sp.set("page", String(f.page ?? 1));
  sp.set("limit", String(Math.min(f.limit ?? 50, 200)));
  return sp.toString();
}
