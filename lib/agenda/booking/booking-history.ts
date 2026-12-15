// Who booked, confirmed or moved one of «Ya agendadas» (owner 1-dec-2026: «quién le dio la cita», behind an
// (i) on each row). Source: the row's own history — GET /appointments/:id/history (the BE resolves
// `actorNombre`) or GET /frontdesk/sessions/:id/history (actor id only; the name comes from /staff/:id).
// Pure, tested.

export type BookingHistoryEvent = {
  id: string
  type: string
  actorId: string | null
  actorNombre?: string | null
  reason: string | null
  createdAt: string
}

export type BookingHistoryLine = {
  id: string
  type: string
  actor: string | null
  at: string
  reason: string | null
}

/** Actor ids the history did not name: the ones to look up. */
export function unnamedActors(
  events: readonly BookingHistoryEvent[]
): string[] {
  return [
    ...new Set(
      events
        .filter((e) => e.actorId && !e.actorNombre?.trim())
        .map((e) => e.actorId as string)
    ),
  ]
}

/** Oldest first (who gave the appointment reads first), each with its actor's name or null. */
export function historyLines(
  events: readonly BookingHistoryEvent[],
  names: ReadonlyMap<string, string>
): BookingHistoryLine[] {
  return [...events]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((e) => ({
      id: e.id,
      type: e.type,
      actor:
        e.actorNombre?.trim() ||
        (e.actorId ? (names.get(e.actorId) ?? null) : null),
      at: e.createdAt,
      reason: e.reason?.trim() || null,
    }))
}
