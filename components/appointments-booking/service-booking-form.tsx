"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { PatientPickerWithCreate } from "@/components/citas/patient-picker-with-create";
import { formatTime12 } from "@/lib/format/time12";
import { SeriesRows, useDayLabel } from "@/components/appointments-booking/series-rows";
import { SeriesFrequency, type SeriesMode } from "@/components/appointments-booking/series-frequency";
import { useCan } from "@/hooks/use-can";
import { usePatientBookingRules, type BookableState } from "@/hooks/use-patient-booking-rules";
import { suggestionKey, useSeriesAvailability, type SeriesNeed } from "@/hooks/use-series-availability";
import { buildSeriesRows, canBookSeries } from "@/lib/agenda/booking/series";
import { balanceReason, capFor, otherCenters } from "@/lib/agenda/booking/booking-cap";
import {
  applySuggestion,
  dropRow,
  groupByTime,
  notCreated,
  seriesHealth,
  seriesSpan,
  overridesOf,
  setRowTime,
  suggestionExclusions,
} from "@/lib/agenda/booking/series-booking";
import {
  addItem,
  fitLoadedTimes,
  generateWeeklyPattern,
  nextDate,
  replaceDate,
  type EditableItem,
} from "@/lib/agenda/booking/series-edit";
import { weekdayOf } from "@/lib/agenda/recurring-plan";
import { todayPR } from "@/lib/format/fecha";
import { normalizeTime, type DaySlots } from "@/lib/agenda/booking/availability";
import type { RecurringPlanItem } from "@/lib/agenda/recurring-plan";
import { agendarVariosServicios, crearSesion, type BookableService } from "@/lib/api/frontdesk";
import type { BookingChannel } from "@/lib/api/types";
import type { ApiWarning } from "@/lib/api/types";
import type { Paciente } from "@/lib/api/pacientes";
import type { Centro } from "@/lib/api/centers";
import {
  resultCenter,
  resultPatient,
  serviceBookingResult,
  type BookingResult,
} from "@/lib/agenda/booking/booking-result";
import { apiErrorLabel } from "@/lib/api/errors";
import { bookableBalanceParts, leftCount } from "@/lib/agenda/service-balance";
import { warningText } from "@/lib/frontdesk/avisos";

// The service booking dialog, opened by picking a time in the day panel (spec "Booking form", Service),
// the same way a medical time opens the appointment dialog: the patient (the screen's, or a search
// here), then the rows, one per date with its own time, status and the planner's suggestion.
// Frequency Manual (default) = the picked date, plus any date added by hand; Semanal = times per week,
// which weekdays and how many in total, the dates filled in from the picked date. One row books as a
// single session; two or more go out as one bulk request per distinct time. A full time is bookable
// (overbook) with a warning, and so is a time outside the agenda («closed», warn never block); a blocked
// row (holiday, already has the service that day) must be fixed or dropped first. Once a row is edited (time, date, suggestion, drop, "+ Add date") the
// rows are that explicit list; changing the mode, days or total regenerates them.
// The patient's bookable balance for the service caps the rows (Semanal total, "+ Add date") and,
// with nothing left or more rows than left, blocks booking with a reason (spec §4).


export interface ServiceBooked {
  patient: Paciente;
  /** Every date that got a session (refresh these). */
  dates: string[];
  /** Everything asked was attempted without a request failing: the form can close. */
  done: boolean;
  /** What was created, skipped and warned about: the success dialog (spec §1). */
  result: BookingResult;
}

// The booking screen is the call center's: its appointments go as "callcenter" (booking-calendar), and so do
// its service sessions, so a patient with no owner is claimed by the agent (cmr-be #744).
const CHANNEL: BookingChannel = "callcenter";

export function ServiceBookingForm({
  center,
  centerInfo,
  serviceId,
  serviceName,
  date,
  time,
  pickedFull,
  patient: screenPatient,
  patientCenterIds,
  bookable: screenBookable,
  bookableState: screenBookableState,
  reloadBookable: screenReloadBookable,
  onBooked,
  onBack,
}: {
  center: string | undefined;
  /** The booking center (the other-center package warning, the success dialog's printout header). */
  centerInfo: Centro | undefined;
  serviceId: string;
  serviceName: string;
  date: string;
  time: string;
  /** The picked time is full in the day panel (booking it overbooks). */
  pickedFull: boolean;
  /** The screen's patient; null = choose one here. */
  patient: Paciente | null;
  /** Centers to search patients in (same as Who's calling); undefined until loaded (or failed). */
  patientCenterIds: string[] | undefined;
  /** The screen's patient's bookable balance per service (usePatientBookingRules). */
  bookable: ReadonlyMap<string, BookableService> | undefined;
  /** Load state of `bookable`; "fail" also when the patient's centers could not be read. */
  bookableState: BookableState;
  /** Reloads the screen's `bookable`, or the patient's centers when those failed. */
  reloadBookable: () => void;
  onBooked: (r: ServiceBooked) => void;
  onBack: () => void;
}) {
  const t = useTranslations("appointmentsBooking");
  const tRoot = useTranslations();
  const format = useFormatter();
  const { can, ready: permsReady } = useCan();
  const canBook = can("frontdesk.create");
  // Without `frontdesk.read` the balance is never read (usePatientBookingRules): say so, not "checking".
  const balanceHidden = permsReady && !can("frontdesk.read");
  const dayLabel = useDayLabel();

  const [localPatient, setLocalPatient] = React.useState<Paciente | null>(null);
  const patient = screenPatient ?? localPatient;
  const patientId = patient?.id;

  // The form is keyed on the picked date, so the start's weekday is fixed for its lifetime.
  const startDay = weekdayOf(date);
  const [mode, setMode] = React.useState<SeriesMode>("manual");
  const [days, setDays] = React.useState<number[]>(() => (startDay === 0 ? [] : [startDay]));
  const [totalChoice, setTotalChoice] = React.useState<number | null>(null);
  const [busy, setBusy] = React.useState(false);

  // The bookable balance for this service: the screen's for its patient, or loaded here (same hook, same
  // rule) for a patient picked in this form. That read waits for the patient's centers (packages from any
  // of them count): never read without them, or another center's package would look like no balance.
  // Until they load it is "loading"; if they failed, the screen's failed state and retry (the centers').
  const ownRules = usePatientBookingRules(
    !screenPatient && patientCenterIds ? localPatient?.id : undefined,
    center,
    patientCenterIds ?? [],
  );
  const waitingCenters = !screenPatient && !patientCenterIds;
  const bookableMap = screenPatient ? screenBookable : ownRules.bookable;
  const bookableState: BookableState = screenPatient
    ? screenBookableState
    : waitingCenters
      ? screenBookableState === "fail"
        ? "fail"
        : "loading"
      : ownRules.bookableState;
  const reloadBookable = screenPatient || waitingCenters ? screenReloadBookable : ownRules.reloadBookable;
  // Known only once loaded; a service missing from the answer has nothing left (strict, never a fallback).
  const balance = bookableState === "ok" ? bookableMap?.get(serviceId) : undefined;
  const bookableLeft = bookableState === "ok" && bookableMap ? (balance?.bookable ?? 0) : undefined;
  const cap = capFor(bookableLeft);
  // What is LEFT to show (bought − used), never minus bookings (owner 1-dec-2026); the cap above stays bookable.
  const left = balance ? leftCount(bookableBalanceParts(balance.bought, balance.booked, balance.bookable)) : 0;
  const total = Math.max(1, Math.min(cap.max, totalChoice ?? cap.defaultTotal));
  const boughtElsewhere = balance && center ? otherCenters(balance.sources, center) : [];

  // The rows as generated, unless edited for this mode, days and total. A row whose date just
  // changed gets its time fitted to that day as soon as the day loads (derived, so no extra render).
  const weekly = mode === "weekly";
  const genKey = weekly ? `${date}|weekly|${days.join(",")}|${total}` : `${date}|manual`;
  const [edits, setEdits] = React.useState<{ key: string; items: EditableItem[] } | null>(null);
  const edited = !!edits && edits.key === genKey;
  const baseItems: EditableItem[] = edited
    ? edits.items
    : weekly
      ? generateWeeklyPattern(date, days, total)
      : [{ date }];

  // Availability is read only once there is a balance to book against.
  const rowDates = patientId && bookableLeft ? baseItems.map((i) => i.date) : [];
  const series = useSeriesAvailability({ center, serviceId, patientId, dates: rowDates });
  const items = fitLoadedTimes(baseItems, series.days, time);
  const editItems = (fn: (items: EditableItem[]) => EditableItem[]) => setEdits({ key: genKey, items: fn(items) });
  const addDate = nextDate(items, 1, todayPR());

  const loadedDays: Record<string, DaySlots | null> = {};
  for (const [d, v] of Object.entries(series.days)) if (v !== "error") loadedDays[d] = v;
  const rowInput = {
    dates: rowDates,
    time,
    overrides: overridesOf(items),
    days: loadedDays,
    holidays: series.holidays,
    existingDates: series.existingDates,
    cancelledDates: series.cancelledDates,
  };
  const firstPass = buildSeriesRows(rowInput);
  const allLoaded = series.ready && rowDates.every((d) => series.days[d] !== undefined);
  const anyFailed = series.failed || rowDates.some((d) => series.days[d] === "error");

  // The planner's suggestion for each loaded row that is not free (asked once per row state).
  const needs: (SeriesNeed & { key: string })[] = series.ready
    ? firstPass
        .filter((r) => r.status !== "free" && series.days[r.date] !== undefined && series.days[r.date] !== "error")
        .map((r) => ({
          index: r.index,
          date: r.date,
          time: r.time,
          key: suggestionKey(r, suggestionExclusions(rowDates, r.index, series.existingDates, series.holidays)),
        }))
    : [];
  const needsKey = needs.map((n) => n.key).join(";");
  const wantSuggestions = series.wantSuggestions;
  const needsRef = React.useRef(needs);
  React.useEffect(() => {
    needsRef.current = needs;
  });
  React.useEffect(() => {
    if (needsKey) wantSuggestions(needsRef.current);
  }, [needsKey, wantSuggestions]);

  const plan: RecurringPlanItem[] = [];
  for (const n of needs) {
    const s = series.suggestions[n.key];
    if (s) {
      plan.push({
        index: n.index,
        requestedDate: n.date,
        date: s.date,
        time: s.time,
        status: s.date === n.date ? "adjustedTime" : "adjustedDate",
      });
    }
  }
  const rows = plan.length ? buildSeriesRows({ ...rowInput, plan }) : firstPass;
  const seriesOk = rows.length > 0 && allLoaded && !anyFailed && canBookSeries(rows);
  const fullRows = rows.filter((r) => r.status === "full").length;

  const span = seriesSpan(rows.map((r) => r.date));
  const health = seriesHealth(rows);
  // From the generated items, not `rows`: rows stay empty until a patient is chosen.
  const single = items.length === 1;
  const sunday = startDay === 0;
  const balanceVerdict = balanceReason(items.length, bookableLeft);
  const balanceIssue = !patient
    ? null
    : balanceHidden
      ? t("typePicker.noBookablePermission")
      : bookableState === "fail"
        ? t("typePicker.bookableFailed")
        : bookableLeft === undefined
          ? t("series.checking")
          : balanceVerdict === "noBalance"
            ? t("series.noBalanceReason")
            : balanceVerdict === "overBalance"
              ? t("series.overBalanceReason", { n: bookableLeft })
              : null;
  const ready = !!patient && canBook && !busy && !sunday && !balanceIssue && seriesOk;
  // What keeps «Agendar» grey, said above it (forms kit): the patient is a missing field; no permission,
  // a Sunday start, the balance (loading, failed, none or fewer than the rows) or rows that cannot go yet are a reason.
  const missing = patient ? [] : [t("series.patient")];
  const reason = !permsReady
    ? tRoot("common.loading")
    : !canBook
      ? t("series.noPermission")
      : sunday
        ? t("series.dateSunday")
        : balanceIssue
          ? balanceIssue
          : patient && !seriesOk
              ? anyFailed
                ? t("series.checkFailed")
                : allLoaded
                  ? t("series.fixRed")
                  : t("series.checking")
              : null;

  const resultOf = (
    p: Paciente,
    created: { date: string; time: string; id?: string }[],
    skipped: string[],
    warnings: ApiWarning[],
  ): BookingResult =>
    serviceBookingResult({
      patient: resultPatient(p),
      center: resultCenter(centerInfo),
      serviceName,
      created,
      // The BE skips only a date the patient already has this service on.
      skipped: skipped.map((date) => ({ date, reason: t("result.skippedHasService") })),
      warnings: warnings.map((w) => warningText(w, tRoot)),
    });

  // One row: a single session on that row's date and time (the picked ones unless edited).
  const bookSingle = async (p: Paciente) => {
    const row = rows[0];
    try {
      const { data, warnings } = await crearSesion(
        { patientId: p.id, serviceId, date: row.date, time: normalizeTime(row.time), channel: CHANNEL },
        center,
      );
      const created = [{ date: row.date, time: row.time, id: data.id }];
      onBooked({ patient: p, dates: [row.date], done: true, result: resultOf(p, created, [], warnings) });
    } catch (err) {
      toast.error(t("toasts.bookFailed", { message: apiErrorLabel(err, tRoot) }));
    }
  };

  const bookSeries = async (p: Paciente) => {
    const groups = groupByTime(rows);
    const created: { date: string; time: string; id?: string }[] = [];
    let createdCount = 0;
    const skipped: string[] = [];
    const warnings: ApiWarning[] = [];
    let failures = 0;
    for (const g of groups) {
      try {
        const res = await agendarVariosServicios(
          { patientId: p.id, serviceIds: [serviceId], dates: g.dates, time: g.time, channel: CHANNEL },
          center,
        );
        const list = Array.isArray(res.data.creadas) ? res.data.creadas : [];
        const made = list.flatMap((s) => (s.date ? [{ date: String(s.date).slice(0, 10), time: s.time ?? g.time, id: s.id }] : []));
        createdCount += list.length;
        created.push(...made);
        // The BE only counts what it skipped (a date the patient already has the service on); the dates
        // are the asked ones it did not create, when every created session carries its date.
        if (Number(res.data.omitidas ?? 0) > 0 && made.length === list.length) {
          skipped.push(...notCreated(g.dates, made.map((m) => m.date)));
        }
        // `advertencias` carries BOOKING_DAY_SKIPPED (a day a blocking rule skipped, BE #547): said, never dropped.
        warnings.push(...res.warnings, ...res.advertencias);
      } catch (err) {
        failures++;
        toast.error(t("toasts.bookFailed", { message: apiErrorLabel(err, tRoot) }));
      }
    }
    if (failures > 0) {
      // Keep only the rows still to book, so a retry does not ask for the booked ones again.
      const done = new Set([...created.map((c) => c.date), ...skipped]);
      editItems((list) => list.filter((i) => !done.has(i.date)));
      series.retry();
    }
    // A partial failure keeps the form open with the rows left; what was created shows on top of it.
    if (createdCount > 0 || failures === 0) {
      onBooked({
        patient: p,
        dates: [...new Set([...created.map((c) => c.date), ...groups.flatMap((g) => g.dates)])],
        done: failures === 0,
        result: resultOf(p, created, skipped, warnings),
      });
    }
  };

  // A ref, not only the state: two fast clicks land before the re-render that disables the button.
  const inFlight = React.useRef(false);
  const book = async () => {
    if (!patient || !ready || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (single) await bookSingle(patient);
      else await bookSeries(patient);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open) onBack();
      }}
      size="xl"
      title={`${serviceName} · ${dayLabel(date)} · ${formatTime12(format, time)}`}
      onSubmit={book}
      submitLabel={single ? t("series.book") : t("series.bookSeries", { n: items.length })}
      submitting={busy}
      missing={missing}
      blocked={!!reason}
      reason={reason}
    >
      <Field label={t("series.patient")} required>
        {screenPatient ? (
          <span className="block text-sm font-medium">
            {screenPatient.displayName || [screenPatient.firstName, screenPatient.lastName].filter(Boolean).join(" ")}
          </span>
        ) : (
          <PatientPickerWithCreate value={localPatient} onChange={setLocalPatient} centerIds={patientCenterIds} />
        )}
        {/* What is LEFT (bought − used) with what is booked beside it, never subtracted (owner 1-dec-2026);
            bookableLeft stays the internal cap. */}
        {!!left && (
          <span className="block text-xs text-muted-foreground tabular-nums">
            {balance && balance.booked > 0
              ? t("typePicker.sessionsLeftBooked", { n: left, booked: balance.booked })
              : t("typePicker.sessionsLeft", { n: left })}
          </span>
        )}
        {boughtElsewhere.length > 0 && (
          <span className="block text-xs text-warning-foreground">
            {t("series.otherCenterWarning", { center: boughtElsewhere.join(", "), here: centerInfo?.name ?? "—" })}
          </span>
        )}
      </Field>

      {/* Until the row has loaded; then its own status (and the full warning below) says it. */}
      {pickedFull && single && !(patient && allLoaded) && (
        <p className="text-sm text-warning-foreground">{t("series.fullWarning")}</p>
      )}

      <SeriesFrequency
        mode={mode}
        onMode={(m) => {
          setMode(m);
          setEdits(null);
        }}
        days={days}
        startDay={startDay}
        onDays={(next) => {
          setDays(next);
          setEdits(null);
        }}
        total={edited ? items.length : total}
        maxTotal={Math.max(1, cap.max)}
        limitedBy20={cap.limitedBy20}
        onTotal={(n) => {
          setTotalChoice(n);
          setEdits(null);
        }}
        disabled={busy || sunday}
      />

      {!sunday && (
        <div className="flex flex-col gap-2 text-sm">
          {weekly && edited && <p className="text-xs text-muted-foreground">{t("series.resetsEdits")}</p>}

          {!patient ? (
            <p className="text-muted-foreground">{t("series.pickPatient")}</p>
          ) : balanceHidden ? (
            <p className="text-muted-foreground">{t("typePicker.noBookablePermission")}</p>
          ) : bookableState === "fail" ? (
            <div className="flex items-center gap-2 text-destructive">
              <span>{t("typePicker.bookableFailed")}</span>
              <Button type="button" size="xs" variant="outline" onClick={reloadBookable}>
                {t("retry")}
              </Button>
            </div>
          ) : bookableLeft === undefined ? (
            <p className="text-muted-foreground">{t("series.checking")}</p>
          ) : bookableLeft === 0 ? (
            <p className="text-destructive">{t("series.noBalanceReason")}</p>
          ) : (
            <>
              {span && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  {!single && (
                    <p className="text-sm font-medium tabular-nums">
                      {t("series.span", { n: rows.length, from: dayLabel(span.first), to: dayLabel(span.last) })}
                    </p>
                  )}
                  {allLoaded && !anyFailed && (
                    <p className="text-xs font-medium">
                      {health.full === 0 && health.blocked === 0 ? (
                        <span className="text-success-foreground">✓ {t("series.allFree")}</span>
                      ) : (
                        <>
                          {health.blocked > 0 && <span className="text-destructive">{t("series.healthBlocked", { n: health.blocked })}</span>}
                          {health.blocked > 0 && health.full > 0 && <span className="text-muted-foreground"> · </span>}
                          {health.full > 0 && <span className="text-warning-foreground">{t("series.healthFull", { n: health.full })}</span>}
                        </>
                      )}
                    </p>
                  )}
                </div>
              )}
              <SeriesRows
                rows={rows}
                days={series.days}
                checking={!series.ready}
                disabled={busy}
                canDrop={rows.length > 1}
                onTime={(index, v) => editItems((list) => setRowTime(list, index, v, time))}
                onDate={(index, d) => editItems((list) => replaceDate(list, index, d))}
                onSuggestion={(index, s) => editItems((list) => applySuggestion(list, index, s, time))}
                onDrop={(index) => editItems((list) => dropRow(list, index))}
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={busy || !addDate || items.length >= cap.max}
                  onClick={() => addDate && editItems((list) => addItem(list, addDate))}
                >
                  {t("series.addDate")}
                </Button>
                {items.length >= cap.max && (
                  <span className="text-xs text-muted-foreground">{t("series.maxDates", { n: cap.max })}</span>
                )}
              </div>
              {anyFailed && (
                <div className="flex items-center gap-2 text-destructive">
                  <span>{t("series.checkFailed")}</span>
                  <Button type="button" size="xs" variant="outline" onClick={series.retry}>
                    {t("retry")}
                  </Button>
                </div>
              )}
              {allLoaded && !anyFailed && !canBookSeries(rows) && (
                <p className="text-destructive">{t("series.fixRed")}</p>
              )}
              {allLoaded && fullRows > 0 && <p className="text-warning-foreground">{t("series.fullWarning")}</p>}
            </>
          )}
        </div>
      )}
    </FormDialog>
  );
}

