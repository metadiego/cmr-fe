"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";

import { historyLines, unnamedActors, type BookingHistoryLine } from "@/lib/agenda/booking/booking-history";
import type { PatientAppointment } from "@/lib/agenda/booking/patient-appointments";
import { getHistorial } from "@/lib/api/citas";
import { getSesionHistorial } from "@/lib/api/session-history";
import { getStaff } from "@/lib/api/personal";
import { apiErrorLabel } from "@/lib/api/errors";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Staff names already looked up this session (a name does not change while the dialog is open).
const staffNames = new Map<string, Promise<string | null>>();
function staffName(id: string, center?: string): Promise<string | null> {
  const hit = staffNames.get(id);
  if (hit) return hit;
  const p = getStaff(id, center)
    .then((s) => [s.name, s.lastName].filter((x) => x?.trim()).join(" ") || null)
    .catch(() => {
      staffNames.delete(id); // a failure is not remembered
      return null;
    });
  staffNames.set(id, p);
  return p;
}

type State = { kind: "loading" } | { kind: "ok"; lines: BookingHistoryLine[] } | { kind: "fail"; message: string };

// The (i) on each «Ya agendadas» row (owner 1-dec-2026): who gave the appointment and when, then who
// confirmed or moved it — the row's own history, loaded only when opened.
export function BookedRowInfo({ appointment: a, center }: { appointment: PatientAppointment; center?: string }) {
  const t = useTranslations("therapyBooking.history");
  const tRoot = useTranslations();
  const format = useFormatter();
  const tenant = a.centerId ?? center;
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<State>({ kind: "loading" });

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      const events = a.kind === "medical" ? await getHistorial(a.id, tenant) : await getSesionHistorial(a.id, tenant);
      const ids = unnamedActors(events);
      const found = await Promise.all(ids.map((id) => staffName(id, tenant)));
      const names = new Map(ids.flatMap((id, i) => (found[i] ? [[id, found[i] as string] as const] : [])));
      if (active) setState({ kind: "ok", lines: historyLines(events, names) });
    })().catch((err) => active && setState({ kind: "fail", message: apiErrorLabel(err, tRoot) }));
    return () => {
      active = false;
    };
  }, [open, a.id, a.kind, tenant, tRoot]);

  const eventLabel = (type: string) =>
    tRoot.has(`appointments.actions.event.${type}`) ? tRoot(`appointments.actions.event.${type}`) : type;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setState({ kind: "loading" });
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title={t("open")}
          aria-label={t("open")}
          className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <HugeiconsIcon icon={InformationCircleIcon} className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b px-4 py-2.5 text-sm font-semibold">{t("title")}</p>
        <div className="px-4 py-3 text-xs">
          {state.kind === "loading" ? (
            <div className="space-y-2">
              <div className="h-3 w-48 animate-pulse rounded bg-muted" />
              <div className="h-3 w-36 animate-pulse rounded bg-muted" />
            </div>
          ) : state.kind === "fail" ? (
            <p className="text-destructive">{state.message}</p>
          ) : state.lines.length === 0 ? (
            <p className="text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="space-y-2">
              {state.lines.map((l) => (
                <li key={l.id} className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">
                      {eventLabel(l.type)} · {l.actor ?? "—"}
                    </span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {format.dateTime(new Date(l.at), "dateAndTime")}
                    </span>
                  </div>
                  {l.reason && <p className="text-muted-foreground">{l.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
