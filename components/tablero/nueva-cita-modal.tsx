"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";

import type { CitaFila } from "@/lib/api/agenda-dia";
import { getTiposCita, getVisitasRecientes, type TipoCita, type Cita } from "@/lib/api/citas";
import { ejecutarAccion } from "@/lib/api/tablero";
import { asignarRecord } from "@/lib/api/pacientes";
import { addDaysToDay, skipSundayClient } from "@/lib/agenda/next-appointment";
import { parseDayUTC, todayPR } from "@/lib/format/fecha";
import { useCan } from "@/hooks/use-can";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ReturnVisitDialog } from "@/components/citas/return-visit-dialog";
import { Button } from "@/components/ui/button";
import { FormFooter } from "@/components/kit/form-footer";
import { useSubmit } from "@/components/kit/use-submit";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}
// 12-hour clock: the AM/PM marker is translated ("02:30 p. m." vs "02:30 PM"), so this
// was the one time format that leaked Spanish into an English session while pinned to es-PR.
function fmtHora(v: unknown, format: ReturnType<typeof useFormatter>): string | null {
  if (v == null || v === "") return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : format.dateTime(d, "time");
}
function fmtFechaCorta(iso: string, format: ReturnType<typeof useFormatter>): string {
  const d = parseDayUTC(iso);
  return d ? format.dateTime(d, "dayMonth") : iso;
}

// SCHEDULING dialog after marking ATTENDED (through `render.postAccion`, not hardcoded).
// "Visit card" UI: hero with avatar + timeline of the visit just completed. The next one is booked in
// the appointment dialog (ReturnVisitDialog), which asks for its time. See docs/specs/ap-board — handoff PR #35.
export function NuevaCitaModal({
  tablero,
  fila,
  centroId,
  render,
  onClose,
  onSaved,
}: {
  tablero: string;
  fila: CitaFila;
  centroId?: string;
  render?: Record<string, unknown> | null; // config por-tablero de la columna (postAccion, agendar_cita…)
  onClose: () => void;
  onSaved?: () => void;
}) {
  const t = useTranslations("nuevaCita");
  const format = useFormatter();
  const { can } = useCan();

  const agendarEnabled = render?.agendar_cita !== false; // módulo de agendamiento (plugged por config)

  const pacienteId = String(fila.pacienteId ?? "");
  const paciente = String(fila.paciente ?? fila.pacienteNombre ?? "");

  const [tipos, setTipos] = React.useState<TipoCita[]>([]);
  const [recientes, setRecientes] = React.useState<Cita[]>([]);
  const [record, setRecord] = React.useState<string>(String(fila.record ?? ""));

  // The appointment dialog is open: on a day of its own (`date`), or asking for it.
  const [booking, setBooking] = React.useState<{ date?: string } | null>(null);
  // One guard for the header and footer actions, so only one runs at a time.
  const { submitting, submit } = useSubmit((fn: () => Promise<void>) => fn());

  // Data-driven catalogues (types + history). Nothing hardcoded.
  React.useEffect(() => {
    let active = true;
    getTiposCita()
      .then((ts) => active && setTipos(ts))
      .catch(() => {});
    if (pacienteId) {
      getVisitasRecientes(pacienteId, centroId)
        .then((v) => active && setRecientes(Array.isArray(v) ? v : []))
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [centroId, pacienteId]);

  const canWrite = can("citas.create");

  const nombreTipo = React.useCallback(
    (id: string) => tipos.find((x) => x.id === id)?.name ?? "",
    [tipos],
  );
  const colorTipo = React.useCallback(
    (id: string) => tipos.find((x) => x.id === id)?.color ?? null,
    [tipos],
  );

  // Visits before today, most recent first (max 4). Clinical context.
  const historial = React.useMemo(() => {
    const hoy = todayPR();
    return [...recientes]
      .filter((c) => String(c.date) < hoy)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 4);
  }, [recientes]);

  // Timeline of the visit just completed (data: the row's timestamps).
  const pasos: Array<{ key: "stepPresent" | "stepConsult" | "stepAttended"; at: unknown; current?: boolean }> = [
    { key: "stepPresent", at: fila.presente },
    { key: "stepConsult", at: fila.en_consulta },
    { key: "stepAttended", at: fila.asistido, current: true },
  ];

  // "DISCHARGE": books no next appointment, only closes (patient attended).
  function onAlta() {
    onSaved?.();
    onClose();
  }

  // "Exit": reverts ATTENDED (back to en_consulta) and closes, also when the revert fails.
  const onSalir = () =>
    submit(async () => {
      try {
        await ejecutarAccion({ boardSlug: tablero, entityId: fila.id, action: "volver_en_consulta" }, centroId);
        onSaved?.();
      } finally {
        onClose();
      }
    });

  const onGenerarRecord = () =>
    submit(async () => {
      if (!pacienteId) throw new Error(t("noPatient"));
      const p = await asignarRecord(pacienteId, centroId);
      setRecord(p.medicalRecordNumber ?? "");
    });

  const canBook = canWrite && agendarEnabled && !!pacienteId;

  // One dialog at a time: closing the appointment dialog without saving comes back to this card.
  if (booking) {
    return (
      <ReturnVisitDialog
        visitId={String(fila.id)}
        patientId={pacienteId}
        centroId={centroId}
        date={booking.date}
        onClose={() => setBooking(null)}
        onSaved={() => {
          onSaved?.();
          onClose();
        }}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !submitting && onClose()}>
      <DialogContent
        className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
        showCloseButton={!submitting}
        onEscapeKeyDown={(e) => submitting && e.preventDefault()}
        onInteractOutside={(e) => submitting && e.preventDefault()}
      >
        {/* Hero */}
        <div className="relative shrink-0 bg-gradient-to-br from-primary/12 via-primary/5 to-transparent px-6 pt-6 pb-5">
          <div className="flex items-start gap-4 pr-8">
            <div className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/15 text-base font-bold text-primary ring-2 ring-primary/25 ring-offset-2 ring-offset-background">
              {initials(paciente)}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary/80">
                {t("eyebrow")}
              </span>
              <DialogTitle className="truncate text-xl leading-tight tracking-tight">
                {paciente || t("patient")}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs">{t("subline")}</DialogDescription>
            </div>
            <div className="shrink-0">
              {record ? (
                <span className="rounded-lg bg-background/70 px-2.5 py-1 font-mono text-sm font-semibold tabular-nums shadow-sm ring-1 ring-border">
                  #{record}
                </span>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={() => onGenerarRecord()} disabled={submitting || !pacienteId}>
                  {t("generateRecord")}
                </Button>
              )}
            </div>
          </div>

          {/* Visit timeline */}
          <div className="mt-5 flex items-center">
            {pasos.map((p, i) => {
              const hora = fmtHora(p.at, format);
              const done = !!p.at || !!p.current;
              return (
                <React.Fragment key={p.key}>
                  {i > 0 && <span className={"mx-1.5 h-0.5 flex-1 rounded-full " + (done ? "bg-primary/60" : "bg-border")} aria-hidden />}
                  <div className="flex flex-col items-center gap-1">
                    <span
                      className={
                        "grid size-6 place-items-center rounded-full text-[10px] font-bold " +
                        (p.current
                          ? "bg-primary text-primary-foreground ring-4 ring-primary/20"
                          : done
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground")
                      }
                    >
                      {p.current ? "●" : "✓"}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t(p.key)}</span>
                    <span className="font-mono text-[10px] tabular-nums text-foreground/70">{hora ?? (p.current ? t("now") : "—")}</span>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Body (scrollable) */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {historial.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("recentVisits")}</span>
              <div className="flex flex-wrap gap-1.5">
                {historial.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs">
                    <span className="size-2 rounded-full" style={{ backgroundColor: colorTipo(String(c.appointmentTypeId)) ?? "var(--muted-foreground)" }} />
                    <span className="font-medium tabular-nums">{fmtFechaCorta(String(c.date), format)}</span>
                    <span className="text-muted-foreground">{nombreTipo(String(c.appointmentTypeId))}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer: booking opens the appointment dialog; the others are standalone actions. */}
        <FormFooter
          className="shrink-0 border-t bg-muted/30 px-6 py-4"
          primary={canBook ? { label: t("book"), onClick: () => setBooking({}) } : []}
          submitting={submitting}
          // Another action running keeps the button disabled but does not relabel it.
          submittingLabel={t("book")}
          extra={
            <>
              <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => onSalir()} disabled={submitting}>
                {t("exit")}
              </Button>
              {/* "Open" (follow-up): the same dialog, starting about a month from today. */}
              {canBook && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBooking({ date: skipSundayClient(addDaysToDay(todayPR(), 30)) })}
                  disabled={submitting}
                >
                  {t("open")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="border-success/40 text-success-foreground hover:bg-success/10"
                onClick={onAlta}
                disabled={submitting}
              >
                {t("discharge")}
              </Button>
            </>
          }
        />
      </DialogContent>
    </Dialog>
  );
}
