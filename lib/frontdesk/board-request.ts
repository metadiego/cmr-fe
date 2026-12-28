/** Query of GET /frontdesk/board. `patientIds` = only their rows (the totals stay the whole day's). */
export function boardQuery(p: {
  service: string
  date: string
  from?: string
  to?: string
  patientIds?: string[]
}): string {
  const sp = new URLSearchParams({ service: p.service, date: p.date })
  if (p.from) sp.set("from", p.from)
  if (p.to) sp.set("to", p.to)
  if (p.patientIds?.length) sp.set("patientIds", p.patientIds.join(","))
  return sp.toString()
}

/** Identity of a loaded board: one patient's rows are never shown under another. */
export const boardKey = (centerId: string, date: string, slug: string, patientId: string | null): string =>
  `${centerId}|${date}|${slug}|${patientId ?? "*"}`
