"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Settings02Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Can } from "@/components/kit/can";
import { CentroPantallaSelector } from "@/components/centro-pantalla-selector";
import { CallcenterMissedAssignedButton } from "@/components/comunicaciones/callcenter/callcenter-missed-assigned-button";
import { WhosCallingPanel } from "@/components/appointments-booking/whos-calling-panel";
import { CallbackCloseOffer } from "@/components/appointments-booking/callback-close-offer";
import { TypeListPanel } from "@/components/appointments-booking/type-list-panel";
import { PatientCard } from "@/components/appointments-booking/patient-card";
import { BookingCalendar } from "@/components/appointments-booking/booking-calendar";
import { ServiceBookingForm } from "@/components/appointments-booking/service-booking-form";
import { useBookingResult } from "@/components/appointments-booking/booking-result-provider";
import { EditAppointmentModal, PatientRail } from "@/components/appointments-booking/patient-rail";
import type { BookingView } from "@/components/appointments-booking/booking-toolbar";
import { useCentroPantalla } from "@/hooks/use-centro-pantalla";
import { useFillViewportHeight } from "@/hooks/use-fill-viewport-height";
import { useResource } from "@/hooks/use-resource";
import { useBookingTypes } from "@/hooks/use-booking-types";
import { usePatientBookingRules, type PatientBookingRules } from "@/hooks/use-patient-booking-rules";
import { bookableCheckKey, unbookableTypeCheck } from "@/lib/agenda/booking/unbookable-type";
import { useBookingCalendar } from "@/hooks/use-booking-calendar";
import { calendarCenter } from "@/lib/agenda/booking/calendar-center";
import { usePatientAppointments } from "@/hooks/use-patient-appointments";
import { useBookingMove } from "@/hooks/use-booking-move";
import type { PatientAppointment } from "@/lib/agenda/booking/patient-appointments";
import { normalizeTime } from "@/lib/agenda/booking/availability";
import { parseBookingParams, toBookingSearch, type BookingKind } from "@/lib/agenda/booking/url-state";
import { monthOf } from "@/lib/agenda/booking/month";
import { periodFocus, periodForKey, type BookingPeriod } from "@/lib/agenda/booking/period";
import { weekDays } from "@/lib/agenda/booking/week";
import {
  blocksViewShortcut,
  isPlainKey,
  isTypingTarget,
  OPEN_MODAL_SELECTOR,
} from "@/lib/agenda/booking/keys";
import { getPaciente, type Paciente } from "@/lib/api/pacientes";
import type { Cita } from "@/lib/api/citas";
import { getServiciosDe, type Servicio } from "@/lib/api/servicios";
import { getCentrosDondePuedo, type Centro } from "@/lib/api/centers";
import { todayPR } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";

// The appointments booking screen (/scheduling/appointments, and the old /services tab route): who is
// calling + what we are booking → a month of free spots → the day's times → book / move / cancel.
// Spec: docs/specs/2026-11-04-appointments-booking-calendar-design.md ("The screen").
//
// Four layouts, by whether a patient and a type are chosen (the spec's states table):
//   no patient, no type → Who's calling? | What are we booking?   (two equal panels)
//   no patient, type    → Who's calling? (narrow) | calendar slot
//   patient, no type    → patient rail | "Book for <name>: what?"
//   patient, type       → patient rail | calendar slot
// kind/typeId/date/patientId and the Day/Week/Month view live in the URL (?type=kind:id&date=&patient=
// &view=) so reload and links restore the screen; the rest (Free/Booked, visible month and
// week, the appointment being moved) is local. D / W / M switch the view (not while typing).
// The work area fills the window (useFillViewportHeight); the panels scroll inside it, never the page.

export type { BookingView };

export interface BookingScreenState {
  kind?: BookingKind;
  typeId?: string;
  date?: string; // YYYY-MM-DD, the selected day
  patientId?: string;
  view: BookingView; // "booked" is only offered for medical types
  period: BookingPeriod; // Day / Week / Month (URL `view=`)
  month: { year: number; month0: number };
  anchor: string; // Week view: any day of the shown week
  movingId: string | null; // the appointment being moved (patient rail → day panel)
}

/** A day from the URL counts only from today on: a stale link to a past day opens on no day. */
function bookableDate(date: string | undefined): string | undefined {
  return date && date >= todayPR() ? date : undefined;
}

function initialState(sp: URLSearchParams): BookingScreenState {
  const url = parseBookingParams(sp);
  const date = bookableDate(url.date);
  const focus = date ?? todayPR();
  return {
    ...url,
    date,
    period: url.period ?? "month",
    view: "free",
    month: monthOf(focus),
    anchor: focus,
    movingId: null,
  };
}

export function BookingScreen() {
  const t = useTranslations("appointmentsBooking");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // `?centro=`: a link that names the clinic (the old services day sheet's redirect) opens there.
  const centro = useCentroPantalla("citas.read", "citas.create", searchParams.get("centro"));
  const center = centro.centroActivo || undefined;

  const [state, setState] = React.useState<BookingScreenState>(() =>
    initialState(new URLSearchParams(searchParams.toString())),
  );
  // ?callback=<id> (from «Agendar» on a callback request): offered for closing after a clean booking.
  const [callbackId] = React.useState(() => searchParams.get("callback"));
  const [callbackToClose, setCallbackToClose] = React.useState<string | null>(null);
  const search = toBookingSearch(state);
  const urlSearch = toBookingSearch(parseBookingParams(new URLSearchParams(searchParams.toString())));

  // State → URL, written by the change itself (not by an effect), so the screen knows which URLs it
  // wrote: `pending` holds them until the router reports them back. Replace, not push: picking a
  // patient or a type is not a history step. Several `update`s in one event all land: the state uses a
  // functional updater, and `latest` (written only here and after each commit, read only in handlers)
  // carries the merged state so each call compares the URL against the previous call's result.
  const [pending, setPending] = React.useState<string[]>([]);
  const latest = React.useRef(state);
  React.useEffect(() => {
    latest.current = state;
  });
  const update = (patch: Partial<BookingScreenState>) => {
    const prev = latest.current;
    const next = { ...prev, ...patch };
    latest.current = next;
    setState((s) => ({ ...s, ...patch }));
    const nextSearch = toBookingSearch(next);
    if (nextSearch !== toBookingSearch(prev)) {
      setPending((p) => [...p, nextSearch]);
      router.replace(`${pathname}${nextSearch}`, { scroll: false });
    }
  };

  // URL → state: a navigation this screen did not make (the sidebar's "Citas" link to the bare route, a
  // link carrying ?patient= or ?type=) re-derives the URL-held fields. Our own writes coming back are
  // dropped from `pending` instead. Adjusted during render (React's "derive from a changed prop" pattern).
  const [seenUrl, setSeenUrl] = React.useState(urlSearch);
  if (urlSearch !== seenUrl) {
    setSeenUrl(urlSearch);
    const echo = pending.indexOf(urlSearch);
    if (echo >= 0) {
      setPending(pending.slice(echo + 1));
    } else {
      setPending([]);
      if (urlSearch !== search) {
        const url = parseBookingParams(new URLSearchParams(urlSearch));
        const date = bookableDate(url.date);
        setState({
          ...state,
          kind: url.kind,
          typeId: url.typeId,
          date,
          patientId: url.patientId,
          period: url.period ?? "month",
          month: date ? monthOf(date) : state.month,
          anchor: date ?? state.anchor,
          movingId: null,
        });
      }
    }
  }

  // ---- Patient: the object picked in the search, or loaded from ?patient=<id> on reload.
  const [picked, setPicked] = React.useState<Paciente | null>(null);
  // Patients are read in every center where the user holds `pacientes.read` (not only the screen's
  // `citas.read` centers): the search and the ?patient load pass them as `centerIds`.
  const patientCentersRes = useResource<Centro[]>(() => getCentrosDondePuedo("pacientes.read"));
  const patientCenters =
    patientCentersRes.state.kind === "ok" ? patientCentersRes.state.data : patientCentersRes.state.kind === "fail" ? [] : null;
  const centerIds = (patientCenters ?? []).map((c) => c.id).join(",");
  const needsLoad = !!state.patientId && picked?.id !== state.patientId;
  const patientRes = useResource<Paciente | null>(
    () =>
      needsLoad && patientCenters && state.patientId
        ? getPaciente(state.patientId, undefined, centerIds ? { centerIds: centerIds.split(",") } : {})
        : Promise.resolve(null),
    [state.patientId, needsLoad, !!patientCenters, centerIds],
  );
  const patient =
    picked && picked.id === state.patientId
      ? picked
      : patientRes.state.kind === "ok"
        ? patientRes.state.data
        : null;

  const pickPatient = (p: Paciente) => {
    setPicked(p);
    update({ patientId: p.id, movingId: null });
  };
  const clearPatient = () => {
    setPicked(null);
    update({ patientId: undefined, movingId: null });
  };

  // ---- Type: medical appointment type or service of the screen's center.
  const types = useBookingTypes(center);
  const chosenType = types.find(state.kind, state.typeId);
  // A type from the URL that does not exist here (another center's service, or deactivated) counts as
  // none chosen once the lists are in, so the picker shows instead of an empty calendar. Not while
  // moving: the moved appointment's type may be missing from the lists (e.g. an inactive medical
  // type), and the calendar stays up, named as the rail names it.
  const typeChosen =
    !!state.kind && !!state.typeId && (types.loading || !!chosenType || !!state.movingId);
  // ---- Booking rules for the chosen patient (first visit vs follow-up, services they can still book),
  // one load per patient + booking center, shared by the type list and the service booking form. It
  // waits for the patient's centers: packages bought in any of them count, and a partial answer must
  // not drop a service the patient has. If those centers cannot be read, the balance counts as failed
  // (error + retry of the centers), never as "no centers".
  const centersFailed = patientCentersRes.state.kind === "fail";
  const loadedRules = usePatientBookingRules(
    patientCentersRes.state.kind === "ok" ? state.patientId : undefined,
    center,
    (patientCenters ?? []).map((c) => c.id),
  );
  const reloadPatientCenters = patientCentersRes.reload;
  const rules: PatientBookingRules =
    centersFailed && state.patientId && center && !loadedRules.bookableHidden
      ? { ...loadedRules, bookable: undefined, bookableState: "fail", reloadBookable: reloadPatientCenters }
      : loadedRules;
  const reloadBookable = rules.reloadBookable;
  // A service from the URL the patient has no sessions left of (a deep link, another patient picked) is
  // cleared so the list shows: decided once per patient + service + center (unbookableTypeCheck).
  const checkedBookable = React.useRef<string | null>(null);
  // Only the URL is written here (an effect must not set state); the URL → state sync above then
  // clears the type, as for any navigation this screen did not make.
  const clearUnbookable = React.useEffectEvent(() => {
    const next = toBookingSearch({ ...latest.current, kind: undefined, typeId: undefined, date: undefined });
    router.replace(`${pathname}${next}`, { scroll: false });
  });
  React.useEffect(() => {
    const check = { patientId: state.patientId, kind: state.kind, typeId: state.typeId, center };
    const verdict = unbookableTypeCheck({
      ...check,
      checkedKey: checkedBookable.current,
      moving: !!state.movingId,
      bookableState: rules.bookableState,
      bookable: rules.bookable,
    });
    if (verdict !== "keep" && verdict !== "clear") return;
    checkedBookable.current = bookableCheckKey(check);
    if (verdict === "clear") clearUnbookable();
  }, [state.patientId, state.kind, state.typeId, center, state.movingId, rules.bookableState, rules.bookable]);

  const pickType = (kind: BookingKind, typeId: string) =>
    update({ kind, typeId, view: kind === "medical" ? state.view : "free", movingId: null });
  const clearType = () => update({ kind: undefined, typeId: undefined, date: undefined, movingId: null });

  // Services belong to a center: switching center drops a chosen service (medical types are global).
  // A move never changes an appointment's center, so switching center by hand also stops a move.
  const centroEstado = {
    ...centro,
    setCentro: (id: string) => {
      centro.setCentro(id);
      if (state.kind === "service") clearType();
      else if (state.movingId) update({ movingId: null });
    },
  };

  // ---- Patient rail: the patient's upcoming/past appointments of both kinds.
  const rail = usePatientAppointments(state.patientId, center);
  // Each clinic has its own service catalogue, so a session booked in another clinic carries an id the
  // screen's catalogue does not have (it showed as a bare «Servicio»): its name comes from its clinic's.
  const otherCenters = [
    ...new Set(
      [...rail.upcoming, ...rail.past]
        .filter((a) => a.kind === "service" && a.centerId && a.centerId !== center)
        .map((a) => a.centerId as string),
    ),
  ]
    .sort()
    .join(",");
  const otherServicesRes = useResource<Servicio[]>(
    () => (otherCenters ? getServiciosDe(otherCenters.split(",")) : Promise.resolve([])),
    [otherCenters],
  );
  const otherServices = otherServicesRes.state.kind === "ok" ? otherServicesRes.state.data : [];
  const reloadRail = rail.reload;

  // ---- Move: the rail's Move points the calendar at the appointment (its type, day and month, warning-tone
  // ring on its day). A move never changes the appointment's center, so while it moves the calendar
  // reads availability from the appointment's OWN center (calendarCenter), whatever the picker or the
  // top bar shows, with a note saying so. The move dialog commits (useBookingMove).
  // Stop, Esc, a change of the screen's center or a reload that no longer lists it ends the move.
  const movingItem = state.movingId ? rail.upcoming.find((a) => a.id === state.movingId) : undefined;
  const calCenter = calendarCenter(center, movingItem);
  const calCenterInfo = [...centro.centros, ...(patientCenters ?? [])].find((c) => c.id === calCenter);
  const calCenterName = movingItem && calCenter !== center ? calCenterInfo?.name : undefined;
  // The screen's OWN center (not the move target above): what «Imprimir citas» prints on the sheet,
  // so a reprint mid-move still shows the patient's home clinic, not wherever the move is pointed at.
  const railCenterInfo = [...centro.centros, ...(patientCenters ?? [])].find((c) => c.id === center);

  // ---- Period: Week asks its six days; Month its month (no Day view, owner 2026-11-24).
  const today = todayPR();
  const shownDate = state.date;
  const setPeriod = (period: BookingPeriod) => {
    if (period === state.period) return;
    const focus = periodFocus({ ...state, date: shownDate }, today);
    const month = monthOf(focus);
    if (period === "month") update({ period, month });
    else update({ period, anchor: focus, month });
  };

  // ---- Calendar data: holidays, the month's free spots, the selected day, Next free and the live
  // refresh (which re-asks the month dates and the selected day an event touches). No «En vivo» badge
  // (owner, 2026-11-24): the refresh still runs, it just is not announced.
  const calendar = useBookingCalendar({
    center: calCenter,
    kind: typeChosen ? state.kind : undefined,
    typeId: typeChosen ? state.typeId : undefined,
    month: state.month,
    date: shownDate,
    patientId: state.patientId,
    week: typeChosen && state.period === "week" ? weekDays(state.anchor) : [],
  });
  const refreshCalendarDates = calendar.refreshDates;

  // After a booking, move, edit or cancel: refresh those dates (month + day), the patient's list and
  // their bookable balance (a service whose last session was just booked must leave the list; the
  // once-per-key check above keeps the open calendar where it is).
  const onAppointmentsChanged = (dates: string[]) => {
    refreshCalendarDates([...new Set(dates.filter(Boolean))]);
    reloadRail();
    reloadBookable();
  };

  const startMove = (a: PatientAppointment) => {
    // The moved session is already booked (a fully booked service): not re-checked when the move ends.
    checkedBookable.current = bookableCheckKey({ patientId: state.patientId, kind: a.kind, typeId: a.typeId, center });
    update({
      movingId: a.id,
      kind: a.kind,
      typeId: a.typeId,
      date: a.date,
      month: monthOf(a.date),
      anchor: a.date,
      view: a.kind === "medical" ? state.view : "free",
    });
  };
  const stopMove = () => update({ movingId: null });
  const onEscape = React.useEffectEvent((e: KeyboardEvent) => {
    // An open dialog (e.g. CitaModal) handles its own Esc first; Esc while typing (the move's reason,
    // the patient search) belongs to that field and never ends the move.
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (isTypingTarget(e.target instanceof HTMLElement ? e.target : null)) return;
    stopMove();
  });
  const isMoving = !!state.movingId;
  React.useEffect(() => {
    if (!isMoving) return;
    const onKey = (e: KeyboardEvent) => onEscape(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMoving]);
  // D / W / M switch the calendar's view: never while typing, never while a modal is open (CitaModal's
  // selects are portaled outside it), never inside a menu or listbox (their type-ahead).
  const onViewKey = React.useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || !isPlainKey(e)) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (blocksViewShortcut(el, !!document.querySelector(OPEN_MODAL_SELECTOR))) return;
    const period = periodForKey(e.key);
    if (!period) return;
    e.preventDefault();
    setPeriod(period);
  });
  React.useEffect(() => {
    if (!typeChosen) return;
    const onKey = (e: KeyboardEvent) => onViewKey(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [typeChosen]);
  // The screen's center changing for any reason (picker, top bar, session) while moving ends the move.
  // Adjusted during render (as the URL → state sync above); movingId is not in the URL, so a plain
  // setState is enough and `latest` catches up after the commit.
  const [seenCenter, setSeenCenter] = React.useState(center);
  if (center !== seenCenter) {
    setSeenCenter(center);
    if (state.movingId) setState((s) => ({ ...s, movingId: null }));
  }

  // The calendar's and the move result's type name: a moved type missing from the lists by its kind.
  const calTypeName =
    chosenType?.name ??
    (movingItem && !types.loading
      ? t(movingItem.kind === "medical" ? "patient.kindMedical" : "patient.kindService")
      : t("loading"));
  const moving = useBookingMove({
    movingItem,
    center,
    patient,
    centerInfo: calCenterInfo,
    typeName: calTypeName,
    onMoved: (dates) => {
      update({ movingId: null });
      onAppointmentsChanged(dates);
    },
  });

  // ---- Service booking: a dialog for the picked time, like the medical one (never while moving: the
  // calendar shows it only then). It books in the calendar's center; a patient chosen in the form
  // becomes the screen's patient once something is booked.
  // What it booked shows in the app-wide success dialog (on top of the form if part of a series failed).
  const { show: showResult } = useBookingResult();
  const serviceForm =
    state.kind === "service" && state.typeId
      ? ({ date, time, clear }: { date: string; time: string; clear: () => void }) => {
          const day = calendar.day;
          const slot =
            day && day !== "error" ? day.slots.find((s) => s.time === normalizeTime(time)) : undefined;
          return (
            <ServiceBookingForm
              key={`${state.typeId}|${date}|${time}`}
              center={calCenter}
              centerInfo={calCenterInfo}
              serviceId={state.typeId ?? ""}
              serviceName={chosenType?.name ?? ""}
              date={date}
              time={time}
              pickedFull={!!slot && (slot.state === "full" || slot.free <= 0)}
              patient={patient}
              // Only a loaded list (no balance read without them); failed centers = a failed balance.
              patientCenterIds={centersFailed ? undefined : patientCenters?.map((c) => c.id)}
              bookable={rules.bookable}
              bookableState={centersFailed ? "fail" : rules.bookableState}
              reloadBookable={centersFailed ? reloadPatientCenters : reloadBookable}
              onBooked={(r) => {
                if (!state.patientId) {
                  // Just booked for them: this service is not re-checked against their balance.
                  checkedBookable.current = bookableCheckKey({
                    patientId: r.patient.id,
                    kind: "service",
                    typeId: state.typeId,
                    center,
                  });
                  pickPatient(r.patient);
                }
                onAppointmentsChanged(r.dates);
                showResult(r.result);
                if (r.done && callbackId) setCallbackToClose(callbackId);
                if (r.done) clear();
              }}
              onBack={clear}
            />
          );
        }
      : undefined;

  // ---- Edit (medical only): the shared CitaModal in edit mode, on the rail's raw appointment.
  const [editing, setEditing] = React.useState<Cita | null>(null);

  // ---- Layout: the work area ends at the window's bottom; its two columns scroll inside themselves.
  const workRef = React.useRef<HTMLDivElement>(null);
  const height = useFillViewportHeight(workRef);
  const start = !state.patientId && !typeChosen;
  const firstName = patient?.firstName;

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        actions={
          <>
            <CentroPantallaSelector estado={centroEstado} />
            <CallcenterMissedAssignedButton allowBookFromRow />
            <Can permiso="citas.config">
              <Button variant="outline" asChild>
                <Link href="/scheduling/slots">
                  <HugeiconsIcon icon={Settings02Icon} strokeWidth={2} data-icon="inline-start" />
                  {t("settings")}
                </Link>
              </Button>
            </Can>
          </>
        }
      />

      <div
        ref={workRef}
        style={height ? { height } : undefined}
        className={cn(
          "grid min-h-0 grid-cols-1 gap-4 lg:grid-rows-[minmax(0,1fr)]",
          // The left column narrows below xl so the calendar keeps room on laptops with the sidebar open.
          start ? "lg:grid-cols-2" : "lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]",
        )}
      >
        {/* LEFT: who is calling, or the chosen patient with their upcoming/past appointments. */}
        {state.patientId ? (
          // `-m-1 p-1`: the card being moved draws a 2px ring outside its box and this scroll area clips both
          // axes; the padding gives the ring room, the negative margin keeps the rail aligned (owner).
          <aside className="-m-1 flex min-h-0 flex-col gap-3 overflow-y-auto p-1" data-slot="booking-patient-rail">
            <PatientCard
              patientId={state.patientId}
              patient={patient}
              failed={patientRes.state.kind === "fail"}
              centers={patientCenters ?? []}
              onClose={clearPatient}
            />
            <PatientRail
              center={center}
              data={rail}
              typeLookup={(kind, id) =>
                types.find(kind, id) ?? (kind === "service" ? otherServices.find((x) => x.id === id) : undefined)
              }
              movingId={movingItem ? movingItem.id : null}
              onMove={startMove}
              onStopMove={stopMove}
              onEdit={(a) => setEditing(rail.citaOf(a.id) ?? null)}
              onCancelled={(a) => onAppointmentsChanged([a.date])}
              patient={patient}
              centerInfo={
                railCenterInfo && {
                  id: railCenterInfo.id,
                  name: railCenterInfo.name,
                  phone: railCenterInfo.phone ?? null,
                  address: railCenterInfo.address ?? null,
                }
              }
              centers={[...centro.centros, ...(patientCenters ?? [])]}
            />
          </aside>
        ) : (
          <WhosCallingPanel centers={patientCenters} onPick={pickPatient} />
        )}

        {/* RIGHT: what we are booking, or the calendar for the chosen type. */}
        {!typeChosen ? (
          <TypeListPanel
            title={
              state.patientId && firstName
                ? t("typePicker.titleFor", { name: firstName })
                : t("typePicker.title")
            }
            center={center}
            patientId={state.patientId}
            patientName={state.patientId ? firstName : undefined}
            types={types}
            rules={rules}
            onPick={pickType}
          />
        ) : (
          <BookingCalendar
            data={calendar}
            center={calCenter}
            centerNote={calCenterName ? t("move.showingCenter", { center: calCenterName }) : undefined}
            kind={state.kind ?? "medical"}
            typeId={state.typeId ?? ""}
            typeName={calTypeName}
            color={chosenType?.color ?? null}
            label={firstName ? t("toolbar.bookingFor", { name: firstName }) : t("toolbar.booking")}
            onClearType={clearType}
            date={shownDate}
            month={state.month}
            view={state.view}
            period={state.period}
            anchor={state.anchor}
            onPeriod={setPeriod}
            onChange={update}
            patient={patient}
            appointmentTypes={types.appointmentTypes}
            moving={moving}
            ringDate={movingItem?.date}
            serviceForm={serviceForm}
            onAppointmentsChanged={onAppointmentsChanged}
          />
        )}
      </div>

      {callbackToClose && <CallbackCloseOffer id={callbackToClose} onClose={() => setCallbackToClose(null)} />}
      {editing && (
        <EditAppointmentModal
          key={editing.id}
          cita={editing}
          patient={patient}
          center={center}
          appointmentTypes={types.appointmentTypes}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            const old = editing.date;
            setEditing(null);
            onAppointmentsChanged([old, saved?.date ? String(saved.date).slice(0, 10) : ""]);
          }}
        />
      )}
    </PageContainer>
  );
}
