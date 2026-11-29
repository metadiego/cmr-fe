// The configuration board's staff warning for one consumption line (GET /resources/configuration, cmr-be PR 3,
// docs/specs/capacity-reads-functions-handoff-be.md §1.2). The warning is computed by the BE from the SAVED
// line (its resource and its role), so a line on screen shows it only while it still matches the saved one:
// a new line, or a role changed and not saved yet, shows nothing until it is saved and the board re-read.

export interface StaffWarning {
  code: string;
  labelKey: string;
}

export interface ConfigurationLine {
  resourceId: string;
  staffRole?: string | null;
  /** Absent on a BE older than PR 3. */
  staffWarning?: StaffWarning | null;
}

export interface ConfigurationRow {
  serviceId: string;
  resources: ConfigurationLine[];
}

const sameRole = (a: string | null | undefined, b: string | null | undefined) => (a || null) === (b || null);

export function staffWarningOfLine(
  board: readonly ConfigurationRow[],
  serviceId: string,
  line: { resourceId: string; staffRole?: string | null },
): StaffWarning | null {
  const saved = board
    .find((r) => r.serviceId === serviceId)
    ?.resources.find((l) => l.resourceId === line.resourceId);
  if (!saved || !sameRole(saved.staffRole, line.staffRole)) return null;
  return saved.staffWarning ?? null;
}
