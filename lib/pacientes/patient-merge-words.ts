// Plain-language pieces of the simplified merge dialog (handoff fusion-simple-de-pacientes, cmr-be
// #883): no technical table of tables/rows on screen, just sentences built from the same plan data.

/** "2 citas" + "3 facturas" → "2 citas, 3 facturas y 1 sesión" (the oxford-less list the catalogue uses). */
export function joinWithAnd(parts: string[], and: string): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} ${and} ${parts[parts.length - 1]}`;
}

/** The surviving record, as shown in a sentence: its record number when it has one, else its name. */
export function recordLabel(ref: { name: string; medicalRecordNumber: string | null }): string {
  return ref.medicalRecordNumber ? `#${ref.medicalRecordNumber}` : ref.name;
}

/** The «same person?» answers the merge would move or drop, or null when there is nothing to say. */
export function identityAnswersMoving(
  answers: { moved: number; dropped: number } | undefined,
): { moved: number; dropped: number } | null {
  return answers && (answers.moved > 0 || answers.dropped > 0) ? answers : null;
}
