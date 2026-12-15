// Checks for the relation type form (app/(app)/configuration/relation-types/page.tsx).
// Empty required fields are «missing»; a filled but invalid value is a «reason» (rule 8).

export const SLUG_PATTERN = /^[a-z0-9_-]+$/
const WHOLE_NUMBER = /^-?\d+$/

export type RelationTypeField = "slug" | "labelKey" | "inverseSlug" | "sortOrder"

/**
 * Required fields still empty, in on-screen order. The slug is fixed after creation. The sort order is
 * optional on create (the BE default applies) but required on edit: a cleared value would be dropped
 * and the save would succeed with no change.
 */
export function relationTypeMissing(s: {
  isNew: boolean
  slug: string
  labelKey: string
  inverseSlug: string
  sortOrder?: string
}): RelationTypeField[] {
  const out: RelationTypeField[] = []
  if (s.isNew && !s.slug.trim()) out.push("slug")
  if (!s.labelKey.trim()) out.push("labelKey")
  if (!s.inverseSlug) out.push("inverseSlug")
  if (!s.isNew && !(s.sortOrder ?? "").trim()) out.push("sortOrder")
  return out
}

/** The first filled-but-invalid value, or null. Text only: it never disables the button. */
export function relationTypeReason(s: {
  isNew: boolean
  slug: string
  sortOrder?: string
}): "slug" | "sortOrder" | null {
  if (s.isNew && s.slug.trim() && !SLUG_PATTERN.test(s.slug.trim())) return "slug"
  if (s.sortOrder?.trim() && !WHOLE_NUMBER.test(s.sortOrder.trim())) return "sortOrder"
  return null
}

/** Blank = undefined (the BE's default); otherwise the whole number (call after the reason check). */
export function relationTypeSortOrder(raw: string): number | undefined {
  const v = raw.trim()
  return v ? Number(v) : undefined
}

/** The label key used when the person does not touch the field. */
export function defaultLabelKey(slug: string): string {
  const s = slug.trim()
  return s ? `patients.relation.${s}` : ""
}

/**
 * Slugs the inverse can be: every existing one plus the slug being created (a symmetric relation such
 * as «spouse» is its own inverse). An invalid slug being typed is not offered.
 */
export function inverseOptions(existing: string[], creating: string): string[] {
  const all = new Set(existing)
  const c = creating.trim()
  if (c && SLUG_PATTERN.test(c)) all.add(c)
  return [...all].sort()
}
