// A generic before→after reader for an audit-trail event whose `payload.antes`/`despues` has no fixed
// field list (e.g. a therapy session event, cmr-be #911 day-list-cancellation-reason-handoff-fe): unlike
// an appointment's reschedule event (fecha/hora/centroId/medicoId, labeled by hand in
// components/citas/cita-actions.tsx's HistorialDialog), any key is shown, humanized.

export interface GenericDiffRow {
  label: string
  from: string
  to: string
}

function val(v: unknown): string {
  return v == null || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v)
}

export function genericEventDiff(
  payload: { antes?: Record<string, unknown> | null; despues?: Record<string, unknown> | null } | null | undefined,
  humanize: (key: string) => string
): GenericDiffRow[] {
  const a = payload?.antes ?? {}
  const d = payload?.despues ?? {}
  const keys = new Set([...Object.keys(a), ...Object.keys(d)])
  const rows: GenericDiffRow[] = []
  for (const key of keys) {
    const from = val(a[key])
    const to = val(d[key])
    if (from !== to) rows.push({ label: humanize(key), from, to })
  }
  return rows
}
