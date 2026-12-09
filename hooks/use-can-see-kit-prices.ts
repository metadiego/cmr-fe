"use client";

import { useCan } from "@/hooks/use-can";

// Owner, 01-dic-2026 (URGENT, cmr-be #788): a facturadora may be denied this permission in her
// profile so she never sees what a kit's own components are individually worth — only the kit's
// price and the invoice total, which stay visible regardless. One shared check, read everywhere a
// kit's "Incluye:" breakdown can show a component price (lib/factura/build-recibo.ts is the single
// choke point: both the on-screen receipt and its ESC/POS print read `componentes[].precio` from it).
export const KIT_PRICES_PERMISSION = "invoice.kit_prices.view";

export function useCanSeeKitPrices(): boolean {
  const { can } = useCan();
  return can(KIT_PRICES_PERMISSION);
}
