// Type-only import — erased by --experimental-strip-types, same reasoning as lib/agenda/recurring-plan.ts:
// keeps this file free of any lib/api runtime import, so it stays testable without a network call.
import type { EhrRole } from "../api/ehr-integration.ts";

// Pure logic behind the pre-marked (never silently decided) role suggestion in the "Link with the
// EHR" dialog (components/personal/ehr-link-section.tsx). Handoff
// docs/specs/vincular-personal-con-el-ehr-handoff-fe.md: compare against the `name` of the live list,
// without accents and lowercased; without an exact match, mark nothing. It reads the person's task
// FUNCTIONS (`GET staff/:id/functions`): the job title it used to read was retired (cmr-be PR 4).

// Task function → the EHR role name(s) that would fit. When there is MORE THAN ONE (a technician may be
// Therapist or Staff), it is ambiguous on purpose: without a single match nothing is pre-marked.
export const FUNCTION_TO_EHR_ROLE_NAMES: Record<string, string[]> = {
  doctor: ["Doctor"],
  nurse: ["Nurse"],
  technician: ["Therapist", "Staff"],
};

export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// Local UI suggestion, recomputed every time against the LIVE role list — never stored or turned into
// a fixed rule. The functions with no EHR meaning (services, front desk…) are ignored; when the rest
// name more than one candidate (doctor and nurse, or a technician), it returns null: the person chooses.
export function suggestEhrRoleId(functionSlugs: readonly string[] | null | undefined, roles: EhrRole[]): string | null {
  const candidates = [...new Set((functionSlugs ?? []).flatMap((slug) => FUNCTION_TO_EHR_ROLE_NAMES[slug] ?? []))];
  if (candidates.length !== 1) return null;
  const wanted = normalize(candidates[0]);
  return roles.find((r) => normalize(r.name) === wanted)?.id ?? null;
}
