import type { CountReportComparison, CountReportRow } from "@/lib/api/inventory-count-reports";

// Whether a report's comparison carries something worth a human's attention — drives the warning
// counter in the detail panel header, so "3 matched, 0 issues" never looks the same as "3 matched,
// 2 differences buried in the lines". A difference/unmapped line, a failed internal check (the vial
// drained further than the text implied) or a systemOnly product (the system discounted something
// the nurse's text never mentioned) all count.
export function countReportIssueCount(comparison: CountReportComparison | null): number {
  if (!comparison) return 0;
  const lineIssues = comparison.lines.filter(
    (l) => l.status === "difference" || l.status === "unmapped",
  ).length;
  const checkIssues = comparison.internalChecks.filter((c) => !c.ok).length;
  return lineIssues + checkIssues + comparison.systemOnly.length;
}

// Filter state the list screen keeps on its own: one definition of "state → request params" so the
// initial load and every refetch agree, and so the mapping (empty string = no filter) has a test
// instead of living only inside the component.
export interface CountReportFiltersState {
  from: string;
  to: string;
  status: string; // "" = every status
  source: string; // "" = every source
  centerIds: string[];
  page: number;
}

export function countReportListParams(f: CountReportFiltersState): {
  from?: string;
  to?: string;
  status?: CountReportRow["status"];
  source?: CountReportRow["source"];
  centerIds?: string[];
  page: number;
  limit: number;
} {
  return {
    from: f.from || undefined,
    to: f.to || undefined,
    status: (f.status || undefined) as CountReportRow["status"] | undefined,
    source: (f.source || undefined) as CountReportRow["source"] | undefined,
    centerIds: f.centerIds.length ? f.centerIds : undefined,
    page: f.page,
    limit: 50,
  };
}
