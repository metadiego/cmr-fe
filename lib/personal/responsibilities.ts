// The words a picker setting stores to say WHICH staff it lists: a panel section's `capacity` and a board
// column's `render.capacidades` (cmr-be resolves each through `functionOfWord`: a task-function slug, or an
// old capability word such as "enfermera"). The staff record's own capabilities were retired in cmr-be
// PR 4, so the options come from the task-function catalog, not from what people have on file.
import { STAFF_FUNCTIONS } from "../pickers/staff-functions.ts";
import type { Translator } from "./positions.ts";

/**
 * Old spellings of the same word. "cc_operator" and "operadora" are the same job (cmr-be maps both to
 * the `operator` function), so a saved setting shows one.
 */
const SYNONYMS: Record<string, string> = { cc_operator: "operadora" };

/** The words with old spellings replaced and duplicates removed, in their original order. */
export function normalizeResponsibilities(tags: readonly string[] | null | undefined): string[] {
  const out: string[] = [];
  for (const raw of tags ?? []) {
    const tag = SYNONYMS[raw.trim()] ?? raw.trim();
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}

/**
 * The options to offer: every task function, then any word already saved that is not one of them (an
 * old word such as "enfermera" stays visible and can be unticked, never lost in silence).
 */
export function functionWordOptions(saved: readonly string[] | null | undefined): string[] {
  const tasks: string[] = [...STAFF_FUNCTIONS];
  return [...tasks, ...normalizeResponsibilities(saved).filter((w) => !tasks.includes(w))];
}

/** The label of such a word: the function's, else the old capability's or job title's, else the word. */
export function functionWordLabel(word: string, t: Translator): string {
  for (const key of [`functions.${word}`, `capacidades.${word}`, `personal.cargo.${word}`]) if (t.has(key)) return t(key);
  return word;
}

/** Specialty only means something for a doctor (the `doctor` function); it stays visible when filled. */
export function showsSpecialty(isDoctor: boolean, specialty: string | null | undefined): boolean {
  return isDoctor || !!specialty?.trim();
}

/**
 * The Consulta preferences (land on Consulta, initial tab) are for front-desk staff (the `front_desk`
 * function); they stay visible for anyone who already has one set, so a saved value is never hidden.
 */
export function showsConsultaPreferences(
  isFrontDesk: boolean,
  p: { frontdeskStartsOnConsultation?: boolean | null; consultationBoardInitialTab?: string | null },
): boolean {
  return isFrontDesk || !!p.frontdeskStartsOnConsultation || !!p.consultationBoardInitialTab;
}
