/** Most recent comment first; the API sends them oldest first. */
export function newestFirst<T extends { createdAt: string }>(comments: readonly T[]): T[] {
  return [...comments].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** When anything last happened on a report: a comment does not touch the report's own `updatedAt`. */
export function lastActivity(report: { updatedAt: string; comments: readonly { createdAt: string }[] }): Date {
  return new Date(Math.max(Date.parse(report.updatedAt), ...report.comments.map((c) => Date.parse(c.createdAt))));
}
