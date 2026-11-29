// The money pickers (owner, 28-nov-2026; cmr-be docs/specs/money-pickers-functions.md): who may be named as
// the seller of an invoice, the cashier of a payment, or who served / voided a refund. A function list
// (lib/pickers/staff-functions.ts) plus, for refunds, the «Gerente» ACCESS ROLE (a position, not a function).
// cmr-be lists the same functions in the invoice list «Usuario» column (`usuarios_facturables`).

import type { StaffFunction } from "./staff-functions.ts";

const SELLER_FUNCTIONS = ["front_desk", "billing", "cashier"] as const satisfies readonly StaffFunction[];

export const MONEY_PICKERS = {
  /** Invoice seller and payment cashier («Cambiar usuario»). */
  seller: { functions: SELLER_FUNCTIONS, accessRoles: [] as readonly string[] },
  /** Refund «Atendido por» / its user, and who voided it. */
  refund: { functions: SELLER_FUNCTIONS, accessRoles: ["manager"] as readonly string[] },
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
