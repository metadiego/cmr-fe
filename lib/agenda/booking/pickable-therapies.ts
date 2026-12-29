import type { BookableService } from "../../api/frontdesk.ts";
import { bookableBalanceParts, type ServiceBalanceParts } from "../service-balance.ts";
import { isAllBooked } from "./type-list.ts";

// The therapies «Programar terapias» lists for a patient. One whose pending sessions all have a date
// stays in the list, marked: when it was left out, front desk read it as a lost purchase (front desk
// report, 29-dec-2026).

export interface PickableTherapy {
  id: string;
  name: string;
  /** Sessions left to book — the bare count, used only when `balance` is null (the source hasn't sent
   * purchased/used/booked yet). */
  bookable: number;
  /** Every pending session is already booked: shown, never added to the visit. */
  allBooked: boolean;
  /** compradas/usadas/agendadas/por-agendar, for the ONE shared label (lib/agenda/service-balance.ts)
   * — never a bare "quedan N" once the caller can compute these (owner, 30-nov-2026). */
  balance: ServiceBalanceParts | null;
  /** Charged per area (the laser): a therapy in the visit shows the areas stepper. */
  perArea: boolean;
  /** The body areas the visit is planned with; null when not charged per area or not planned yet. */
  plannedAreas: number | null;
  /** Per visit, or per area when `perArea`; null = not known yet (the BE plans it once in the visit). */
  minutes: number | null;
}

/** Those that can be added first, then the fully booked ones; catalogue order inside each. */
export function pickableTherapies(
  services: Iterable<{ id: string; name: string; sortOrder: number }>,
  bookable: ReadonlyMap<string, BookableService>,
  perAreaIds: ReadonlySet<string>,
  legs: ReadonlyArray<{ serviceId: string; areas: number; minutes: number }>,
): PickableTherapy[] {
  const legOf = new Map(legs.map((l) => [l.serviceId, l]));
  const out: PickableTherapy[] = [];
  for (const s of [...services].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))) {
    const row = bookable.get(s.id);
    if (!row) continue;
    const perArea = perAreaIds.has(s.id);
    const leg = legOf.get(s.id);
    // The BE gives a duration only for a planned leg; per-area therapies show it per area.
    const minutes = !leg ? null : perArea && leg.areas > 0 ? Math.round(leg.minutes / leg.areas) : leg.minutes;
    out.push({
      id: s.id,
      name: s.name,
      bookable: row.bookable,
      allBooked: isAllBooked(row),
      balance: bookableBalanceParts(row),
      perArea,
      plannedAreas: perArea && leg && leg.areas > 0 ? leg.areas : null,
      minutes,
    });
  }
  return out.sort((a, b) => Number(a.allBooked) - Number(b.allBooked));
}
