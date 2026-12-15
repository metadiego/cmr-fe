// Handoff corregir-cita-agendada (cmr-be #838): «Corregir» is offered only on a live, not-yet-attended
// session — once it is attended, the BE's own repair flow is the way to fix it, never this one.

import { groupIn, rowGroup, type StagedRow } from "../lifecycle/stage-groups.ts";

/** Whether the row's own menu should offer «Corregir» (permission already checked by the caller). */
export function showCorregir(canCorregir: boolean, cancelada: boolean, row: StagedRow): boolean {
  if (!canCorregir || cancelada) return false;
  const attended = groupIn("therapy", rowGroup("therapy", row), ["done"]);
  return !attended;
}
