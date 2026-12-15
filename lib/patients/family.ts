// Pure helpers of the «Familia» panel on the patient record. No React.

import type { FamilyLink } from "../api/patient-family.ts"

export interface FamilyRow {
  /** null = another center (the BE hides the person) or a record with no name. */
  name: string | null
  record: string | null
  /** null = no link to the other record (other center). */
  href: string | null
  otherCenter: boolean
}

export function familyRow(link: Pick<FamilyLink, "other" | "otherCenter">): FamilyRow {
  if (!link.other) return { name: null, record: null, href: null, otherCenter: true }
  const name = [link.other.firstName, link.other.lastName].filter(Boolean).join(" ").trim()
  return {
    name: name || null,
    record: link.other.medicalRecordNumber || null,
    href: `/patients/${link.other.id}`,
    otherCenter: link.otherCenter,
  }
}

/**
 * A relation's text: its translation when the catalogue key exists, else the key's last part
 * («patients.relation.great_aunt» → «great aunt»). A raw key never reaches the screen.
 */
export function relationText(
  labelKey: string,
  has: (key: string) => boolean,
  translate: (key: string) => string
): string {
  if (!labelKey) return ""
  if (has(labelKey)) return translate(labelKey)
  return (labelKey.split(".").pop() ?? "").replace(/[_-]+/g, " ")
}

/** Search results without the current patient (a person cannot be their own relative). */
export function withoutPatient<T extends { id: string }>(items: T[], patientId: string | undefined): T[] {
  return patientId ? items.filter((p) => p.id !== patientId) : items
}

/**
 * Whether a patient search answered with patients of more than one center (the BE searches every center
 * the person can read), so each row must say its center: two «María Rivera» are otherwise the same row.
 */
export function mixesCenters(items: { clinicId?: string | null }[]): boolean {
  return new Set(items.map((p) => p.clinicId).filter(Boolean)).size > 1
}
