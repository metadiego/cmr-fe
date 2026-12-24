"use client";

import { getCuposLibres } from "@/lib/api/citas";
import { closingHoliday, dayFree } from "@/lib/agenda/appointment-when";
import { useResource } from "@/hooks/use-resource";

/** `free` is null for a day with no hours; `closed` names the holiday that closes it. */
export type WeekDay = { free: number | null; closed: string | null };

/**
 * Free places of the appointment type on each day of the dialog's week strip (one available-slots call
 * per day, the same endpoint as the picked day's hours). A day that fails or has no hours has no count;
 * one closed by a holiday says so. Nothing is loaded without clinic or type.
 */
export function useWeekFree(clinicId: string, dates: string[], typeId: string): Record<string, WeekDay> {
  const key = dates.join(",");
  const res = useResource<Record<string, WeekDay>>(
    async () => {
      if (!clinicId || !typeId || dates.length === 0) return {};
      const counts = await Promise.all(
        dates.map((d) =>
          getCuposLibres(d, typeId, clinicId)
            .then((c): WeekDay => ({
              free: dayFree((c?.slots ?? c?.franjas ?? []).map((s) => ({ time: s.time, vacios: s.free }))),
              closed: closingHoliday(c?.holidays)?.name ?? null,
            }))
            .catch((): WeekDay => ({ free: null, closed: null })),
        ),
      );
      return Object.fromEntries(dates.map((d, i) => [d, counts[i]]));
    },
    [clinicId, key, typeId],
  );
  return res.state.kind === "ok" ? res.state.data : {};
}
