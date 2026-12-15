// One chip per optional of a kit line (owner, 9-dec-2026): what the line includes and what it goes
// without, always visible on the invoice. Leaving an optional out is normal (many knees must not get the
// infiltration), so this is information, never a warning: included first, then the ones left out.

export type KitOptional = { componentId: string; name: string; incrementalPrice?: number | null; incluido: boolean };
export type KitOptionalChip = { id: string; name: string; price: number; included: boolean };

export function kitOptionalChips(optionals: readonly KitOptional[]): KitOptionalChip[] {
  const chips = optionals.map((o) => ({ id: o.componentId, name: o.name, price: Number(o.incrementalPrice) || 0, included: !!o.incluido }));
  return [...chips.filter((c) => c.included), ...chips.filter((c) => !c.included)];
}
