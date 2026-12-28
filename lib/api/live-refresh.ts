// Whether a live event makes a screen reload. See docs/specs/patient-desk-live-refresh.md.

// `panel_notificacion` is NOT here: a nurse accepting a patient writes their name on the session, and
// no `sesion` event says so.

/** Events that change nothing in the therapy queue. `personal` does: it says who is free. */
export const NOT_ABOUT_THE_QUEUE: ReadonlySet<string> = new Set(["alerta", "nota_dia", "pick_ticket", "desk-list"])

/** Events that change nothing in a day's sessions and consultations. */
export const NOT_ABOUT_THE_DAY: ReadonlySet<string> = new Set([...NOT_ABOUT_THE_QUEUE, "personal"])

/** Why a screen is told to reload: a live event, or a recovery (tab seen again, network back, poll). */
export type RefreshCause = "event" | "recovery"

export function eventRefreshes(
  e: { entity: string },
  opts: {
    only?: string
    ignore?: ReadonlySet<string>
    visible: boolean
    /** For a screen that must keep up unseen: the nursing panel, whose alarm sounds from its data. */
    whileHidden?: boolean
  }
): boolean {
  if (opts.only && e.entity !== opts.only) return false
  if (opts.ignore?.has(e.entity)) return false
  return opts.visible || !!opts.whileHidden
}
