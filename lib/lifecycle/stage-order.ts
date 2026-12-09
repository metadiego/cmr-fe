/**
 * Every stage a row can show (booking stages and care stages), in lifecycle order: the order a list
 * offers them in a filter and sorts them by (the Citas day screen's "Estado"). Lives here because
 * stage values are spelled only inside lib/lifecycle/ (old-status-readers.test.ts).
 */

import type { BookingStatus, CareStatus } from "./stage-groups.ts"

export const STAGE_ORDER: readonly (BookingStatus | CareStatus)[] = [
  "booked",
  "confirmed",
  "arrived",
  "waiting",
  "called",
  "triage",
  "in_consultation",
  "in_therapy",
  "done",
  "not_served",
  "no_show",
  "rescheduled",
  "cancelled",
]
