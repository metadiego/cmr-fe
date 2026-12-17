// One door for a call row coming from `GET /callcenter/calls` (v2).
//
// cmr-be's English field map (`src/core/api-ingles/campos.ts`) gives each Spanish key ONE English
// name, and it chose `direccion` → `address` (most tables mean a street address). So on v2 a call's
// entrante/saliente/interna arrives as `address`, and a screen reading `direction` saw nothing.

export type CallDirectionValue = "entrante" | "saliente" | "interna"

const DIRECTIONS: ReadonlySet<string> = new Set([
  "entrante",
  "saliente",
  "interna",
])

function realDirection(value: unknown): CallDirectionValue | null {
  return typeof value === "string" && DIRECTIONS.has(value)
    ? (value as CallDirectionValue)
    : null
}

/** The row as the screens read it: `direction` filled from `direction` or else `address`. */
export function callFromApi<
  T extends { direction?: unknown; address?: unknown },
>(row: T): Omit<T, "direction"> & { direction: CallDirectionValue | null } {
  return {
    ...row,
    direction: realDirection(row.direction) ?? realDirection(row.address),
  }
}

/** An extension as shown: a switchboard trunk (`trunk_5`) by name, none as a muted dash. */
export function extensionDisplay(
  extension: string | null,
  translate: (key: string, values?: Record<string, string>) => string
): string {
  if (!extension) return "—"
  const trunk = /^trunk_(\d+)$/.exec(extension)
  return trunk ? translate("callcenter.trunk", { number: trunk[1] }) : extension
}
