import { apiFetch, oneCenterPath } from "./client";
import type { Scope } from "./cupos";
import { holidayDates, mergeHolidays } from "@/lib/agenda/booking/holidays";
import type { HolidayRule } from "@/lib/agenda/holiday-rules";

// Holidays. Per-center or global (scope). `bloqueaAgenda` decides whether the
// day closes scheduling (true) or is just informational (false).
// Contract: /api/v1/festivos (CRUD admin).

// cmr-be PR #988, handoff-feriados-calculados.md: a holiday that moves every year (Good Friday,
// Thanksgiving) now carries a RULE — `date` resolves straight off `date`/`recursAnnually` as before,
// `easter`/`nth_weekday` are computed by the BE and arrive ALREADY resolved to the queried year in
// `date`. Hand-typed ahead of a working `gen:api` run (same limitation noted on other handoffs built
// this session — see the commit this change ships in).
export interface Festivo {
  id: string;
  date: string; // "YYYY-MM-DD" (recurrentes resueltos al año consultado; calculados, idem)
  name: string;
  recursAnnually: boolean;
  blocksSchedule: boolean;
  active: boolean;
  clinicId: string | null; // se dice igual (CAMPOS_IGUALES); null = global
  rule?: HolidayRule | null; // ausente/null en datos viejos == "date"
  easterOffsetDays?: number | null; // -70..70, solo rule="easter"
  ruleMonth?: number | null; // 1-12, solo rule="nth_weekday"
  ruleWeekday?: number | null; // 1=lunes..7=domingo, solo rule="nth_weekday"
  ruleNth?: number | null; // 1-5, -1 = último, solo rule="nth_weekday"
}

export interface FestivoInput {
  // Con una regla calculada (easter/nth_weekday) NO se manda `date`: el BE guarda una fecha de
  // ejemplo y pone `recursAnnually` él solo — por eso es opcional aquí, a diferencia de antes.
  date?: string;
  name: string;
  recursAnnually?: boolean;
  blocksSchedule?: boolean; // default true (cierra la agenda)
  active?: boolean;
  rule?: HolidayRule;
  easterOffsetDays?: number;
  ruleMonth?: number;
  ruleWeekday?: number;
  ruleNth?: number;
  // OJO (hueco BE): el DTO del BE nombra este campo `scope` en inglés, pero el middleware de v2 traduce
  // la clave entrante `scope`→`alcance` (candidato de alcance/ambito) y el DTO ya no lo reconoce. No hay
  // clave que sobreviva como `scope` desde el FE. Requiere fix BE (añadir `scope` a NUNCA_SE_TRADUCEN o
  // renombrar el campo del DTO a `alcance`). Ver reporte. default "centro"; "global" needs citas.config.global
  scope?: Scope;
}

// `anio` NO está en el mapa de campos → la query pasa tal cual al @Query('anio') del BE.
// `scope`: mismo hueco BE que en el body (ver FestivoInput).
function params(q: { anio?: number; scope?: Scope }): string {
  const sp = new URLSearchParams();
  if (q.anio != null) sp.set("anio", String(q.anio));
  if (q.scope) sp.set("scope", q.scope);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

// GET /holidays?anio=&scope= — a clinic's holidays name it as `centerIds` (the BE reads every clinic in
// scope otherwise): the picked `centroId`, else the top bar's. The company-wide ones (`global`) have none.
export async function getFestivos(
  q: { anio?: number; scope?: Scope; centroId?: string } = {},
): Promise<Festivo[]> {
  if (q.scope === "global") return apiFetch<Festivo[]>(`/holidays${params(q)}`, {}, null);
  return apiFetch<Festivo[]>(await oneCenterPath(`/holidays${params(q)}`, q.centroId), {}, q.centroId);
}

/**
 * The blocking holiday days of ONE center for the booking screens, over several years. GET /holidays
 * ignores X-Tenant-ID (it answers for every readable center and, for a multi-center user, leaves the
 * global ones out), so this asks for the center list AND scope=global and filters/merges on the
 * client (lib/agenda/booking/holidays.ts). A failure rejects: the caller must not treat it as "none".
 */
export async function getBookingHolidays(years: number[], center: string): Promise<string[]> {
  const lists = await Promise.all(
    years.flatMap((anio) => [getFestivos({ anio, centroId: center }), getFestivos({ anio, scope: "global" })]),
  );
  return holidayDates(mergeHolidays(lists), center);
}

export function createFestivo(input: FestivoInput, centroId?: string): Promise<Festivo> {
  const tenant = input.scope === "global" ? null : centroId;
  return apiFetch<Festivo>(
    "/holidays",
    { method: "POST", body: JSON.stringify(input) },
    tenant,
  );
}

export function updateFestivo(
  id: string,
  input: Partial<FestivoInput>,
  centroId?: string,
): Promise<Festivo> {
  const tenant = input.scope === "global" ? null : centroId;
  return apiFetch<Festivo>(
    `/holidays/${id}`,
    { method: "PUT", body: JSON.stringify(input) },
    tenant,
  );
}

export function deleteFestivo(
  id: string,
  opts: { scope?: Scope; centroId?: string } = {},
): Promise<void> {
  const tenant = opts.scope === "global" ? null : opts.centroId;
  return apiFetch<void>(`/holidays/${id}`, { method: "DELETE" }, tenant);
}
