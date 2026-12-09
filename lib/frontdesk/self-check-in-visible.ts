export interface SelfCheckInSettingRow {
  clinicId: string;
  selfCheckInEnabled: boolean;
}

/**
 * Whether the desk's self check-in icon (and anything gated on it — the badge, the "autoregistro"
 * filter) should be shown. Fails CLOSED: hidden while the settings are loading, on any read error, or
 * when the center has no row / is switched off. A disabled feature is hidden, not shown disabled —
 * and a transient glitch must never flash it back on (owner, 05-dic-2026: it showed in Caguas for
 * staff reading a permission-gated panel that 403'd and failed open).
 */
export function selfCheckInVisible(
  state: "loading" | "ok" | "fail",
  rows: SelfCheckInSettingRow[] | undefined,
  centerId: string | undefined,
): boolean {
  if (state !== "ok" || !centerId || !rows) return false;
  return rows.find((r) => r.clinicId === centerId)?.selfCheckInEnabled === true;
}
