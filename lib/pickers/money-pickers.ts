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
