import type { Sesion } from "../api/frontdesk.ts"
import { LIVE, rowInGroups } from "../lifecycle/stage-groups.ts"

// The explicit compradas/usadas/agendadas/por-agendar breakdown (handoff saldo-al-citar-explicito,
// 28-nov-2026): a same-day visit a purchase auto-marked present is booked, not used — only an
// attended session counts as used. "Vivas" = from today on, in a LIVE group (never done, never
// cancelled) — read through the stage groups, not the old status words.
export function bookedCount(sessions: Sesion[], today: string): number {
  return sessions.filter((s) => s.date >= today && rowInGroups("therapy", s, LIVE.therapy)).length
}

// Por agendar: lo pendiente menos lo ya agendado, nunca negativo.
export function toBookCount(pending: number, booked: number): number {
  return Math.max(0, pending - booked)
}

type Translate = (key: string, values?: Record<string, number>) => string

export type ServiceBalanceParts = { purchased: number; used: number; booked: number; toBook: number }

// bookable-services sends purchased/used beside bought/booked/bookable. Its `bought` is what is still
// PENDING, not the purchase: taking it for the purchase read «Quedan 7 de 7» with 12 bought (front desk
// report, 29-dec-2026). Without purchased/used (a BE older than that date) the parts are derived from
// the other three. Every booking screen shares this, so they show the same label (owner, 30-nov-2026).
export function bookableBalanceParts(b: {
  bought: number
  booked: number
  bookable: number
  purchased?: number
  used?: number
}): ServiceBalanceParts {
  return {
    purchased: b.purchased ?? b.bought,
    used: b.used ?? Math.max(0, b.bought - b.booked - b.bookable),
    booked: b.booked,
    toBook: b.bookable,
  }
}

/** What is LEFT of what was bought: purchased − used (attended only). Bookings never subtract here
 *  (owner, 1-dec-2026, Bayamón 85851: 12 bought, all intact, one booked read «quedan 11»). */
export function leftCount(parts: Pick<ServiceBalanceParts, "purchased" | "used">): number {
  return Math.max(0, parts.purchased - parts.used)
}

// The ONE label for a patient's therapy balance when booking (handoff saldo-al-citar-explicito,
// 28-nov-2026, and owner 1-dec-2026): «{purchased} compradas · {used} usadas · quedan {left}», plus
// «· {booked} ya agendada(s)» only when something is booked — information beside it, never subtracted.
// The cap that stops booking past what was bought (bookable = bought − used − booked, `toBook`) stays
// internal and is not presented as «quedan». `parts` null only when the source hasn't sent
// purchased/used yet — the lone remaining use of the bare count. `t` must resolve `remaining` /
// `balance` / `balanceNoBooked` (therapyPlanner and therapyBooking both carry the same three).
export function serviceBalanceLabel(t: Translate, parts: ServiceBalanceParts | null, fallbackPending: number): string {
  if (!parts) return t("remaining", { n: fallbackPending })
  const { purchased, used, booked } = parts
  const left = leftCount(parts)
  return booked > 0 ? t("balance", { purchased, used, left, booked }) : t("balanceNoBooked", { purchased, used, left })
}
