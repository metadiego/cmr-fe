/** A value that repeats its column's name at the start, without it: «CONSULTA SEGUIMIENTO» under
 * «Consulta» → «SEGUIMIENTO». Whole when nothing readable is left («Consulta», «Consulta de dolor»). */
export function withoutColumnName(value: string, columnName: string): string {
  const name = columnName.trim().toLowerCase()
  if (!name || !value.toLowerCase().startsWith(`${name} `)) return value
  const rest = value.slice(name.length).trim()
  return !rest || !/^[\p{L}\p{N}]/u.test(rest) || /^(de|del|con|para|por|y|of|for|with)\s/i.test(rest) ? value : rest
}
