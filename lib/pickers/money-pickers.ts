// The money pickers (owner, 28-nov-2026; cmr-be docs/specs/money-pickers-functions.md): who may be named as
// the seller of an invoice, the cashier of a payment, or who served / voided a refund. Pickers list by
// FUNCTION only, never by access role (owner rule). cmr-be lists the seller functions in the invoice list
// «Usuario» column (`usuarios_facturables`).

import type { StaffFunction } from "./staff-functions.ts";

// Gerente sells and cashes too (owner, 5-dic-2026); it is never in the doctor/nurse/technician lists.
const SELLER_FUNCTIONS = ["front_desk", "billing", "cashier", "manager"] as const satisfies readonly StaffFunction[];

export const MONEY_PICKERS = {
  /** Invoice seller and payment cashier («Cambiar usuario»). */
  seller: { functions: SELLER_FUNCTIONS },
  /** Refund «Atendido por» / its user, and who voided it: the same sellers (Gerente included). */
  refund: { functions: SELLER_FUNCTIONS },
} as const;

export type MoneyPicker = keyof typeof MONEY_PICKERS;

interface Row {
  id: string;
  name?: string | null;
  lastName?: string | null;
  worksHere?: boolean;
}

/**
 * The list plus whoever the record has now when they are not in it (a historical seller without these
 * functions), named as the record names them and listed under «others», so the picker shows the current value
 * instead of a blank.
 */
export function withCurrent<T extends Row>(
  list: readonly T[],
  current: { id?: string | null; name?: string | null } | null | undefined,
): readonly (T | Row)[] {
  if (!current?.id || list.some((r) => r.id === current.id)) return list;
  return [...list, { id: current.id, name: current.name ?? null, lastName: null, worksHere: false }];
}
