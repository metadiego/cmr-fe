// Pure checks for the relation-type catalog form (Configuración → Datos del paciente, cmr-be #857).

export type RelationTypeDraft = { slug: string; labelKey: string; inverseSlug: string; sortOrder: string };

/** A slug is a lowercase machine word: spaces and dashes become underscores, everything else non-alphanumeric goes. */
export function normalizeRelationSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

/** Problems with a filled draft that are not «missing»: a slug already in the catalog, or an order that is not a whole number. */
export function relationTypeProblems(
  draft: RelationTypeDraft,
  existingSlugs: readonly string[],
  isEdit: boolean,
): { duplicateSlug: boolean; badOrder: boolean } {
  const slug = normalizeRelationSlug(draft.slug);
  const order = draft.sortOrder.trim();
  return {
    duplicateSlug: !isEdit && slug !== "" && existingSlugs.includes(slug),
    badOrder: order !== "" && !/^-?\d+$/.test(order),
  };
}

/** The body the BE expects; the slug only travels on create (it cannot be edited). */
export function relationTypeBody(draft: RelationTypeDraft, isEdit: boolean) {
  const order = draft.sortOrder.trim();
  const base = {
    labelKey: draft.labelKey.trim(),
    inverseSlug: normalizeRelationSlug(draft.inverseSlug),
    ...(order !== "" ? { sortOrder: Number(order) } : {}),
  };
  return isEdit ? base : { slug: normalizeRelationSlug(draft.slug), ...base };
}
