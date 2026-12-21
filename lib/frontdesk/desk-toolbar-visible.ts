export interface DeskToolbarVisibleRow {
  clinicId: string;
  items: { key: string; visible: boolean }[];
}

/**
 * Whether one patient-desk toolbar/header element should show. Fails OPEN: visible while loading,
 * on any read error, or when the center or the key is missing from the response. Only an explicit
 * `visible === false` hides. These are operational aids (the billing nudge, the "Citar" button) —
 * hiding one on an error would make it vanish silently, while showing it on an error only keeps what
 * was already on screen. Opposite of self check-in (`self-check-in-visible.ts`), which fails
 * CLOSED because a visible QR in a center without self check-in sends patients to a dead door.
 */
export function deskToolbarVisible(
  state: "loading" | "ok" | "fail",
  rows: DeskToolbarVisibleRow[] | undefined,
  centerId: string | undefined,
  key: string,
): boolean {
  if (state !== "ok" || !centerId || !rows) return true;
  const center = rows.find((r) => r.clinicId === centerId);
  const item = center?.items.find((i) => i.key === key);
  return item?.visible !== false;
}
