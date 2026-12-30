"use client";

import * as React from "react";

import type { BookingResult } from "@/lib/agenda/booking/booking-result";
import { getMyCallsToday } from "@/lib/api/booking-sources";
import { bookingSourceTargets, noCallsToday, type MyCallsToday } from "@/lib/comunicaciones/booking-source";
import { AppointmentPrintDialog } from "./appointment-print-dialog";
import { BookingResultDialog } from "./booking-result-dialog";
import { BookingSourceDialog } from "./booking-source-dialog";

// The app-wide booking success dialog (spec §1): mounted once in the shell, so it outlives the form
// that booked (CitaModal and the service form unmount on save) and no screen wires it by hand.
//
// Chained BEFORE it (owner, 23-dec): «¿De qué llamada salió esta cita?» (cmr-be docs/specs/booking-call-picker.md).
// On a new booking the BE is asked first whether to ask (`ask`; false when it already knows the call); if so the question opens and the result
// dialog follows when it closes (saved or dismissed). Otherwise, on a failed read, or when the read takes
// longer than ASK_WAIT_MS, the result shows straight away with no question: the BE then guesses the
// source, so nothing is lost and the result is never held up for long.
// With no call at all to point at, the question is skipped (owner, 23-dec) and NOTHING is saved: the list
// holds finished calls only, so a call still in progress while booking is missing from it, and a saved
// «No salió» would be a false fact that beats the BE's own guess once that call ends.

/** The longest the result dialog waits for «ask?» before showing without the question. */
const ASK_WAIT_MS = 3000;

type BookingResultValue = { show: (result: BookingResult) => void };

type SourceQuestion = {
  calls: MyCallsToday;
  appointmentIds: string[];
  patient: { id: string; name: string };
  centerId?: string;
};

const BookingResultContext = React.createContext<BookingResultValue | null>(null);

/** The question for a booking, or null (nothing to ask, not asked, failed, or too slow). Never rejects. */
function sourceQuestion(r: BookingResult): Promise<SourceQuestion | null> {
  const ids = bookingSourceTargets(r);
  const { id: patientId, name } = r.patient;
  if (ids.length === 0 || !patientId) return Promise.resolve(null);
  const centerId = r.center.id;
  const read = getMyCallsToday(patientId).then(
    (calls) => {
      if (!calls.ask) return null;
      if (noCallsToday(calls)) return null;
      return { calls, appointmentIds: ids, patient: { id: patientId, name }, centerId };
    },
    () => null,
  );
  const tooSlow = new Promise<null>((resolve) => setTimeout(() => resolve(null), ASK_WAIT_MS));
  return Promise.race([read, tooSlow]);
}

export function BookingResultProvider({ children }: { children: React.ReactNode }) {
  const [result, setResult] = React.useState<BookingResult | null>(null);
  const [question, setQuestion] = React.useState<SourceQuestion | null>(null);
  // The result waiting behind the question; the token drops a late answer for an older booking.
  const queued = React.useRef<BookingResult | null>(null);
  const token = React.useRef(0);

  const show = React.useCallback((r: BookingResult) => {
    const mine = ++token.current;
    setResult(null);
    setQuestion(null);
    queued.current = null;
    void sourceQuestion(r).then((q) => {
      if (mine !== token.current) return;
      if (q) {
        queued.current = r;
        setQuestion(q);
      } else {
        setResult(r);
      }
    });
  }, []);

  const closeQuestion = React.useCallback(() => {
    setQuestion(null);
    const r = queued.current;
    queued.current = null;
    if (r) setResult(r);
  }, []);

  const value = React.useMemo<BookingResultValue>(() => ({ show }), [show]);
  return (
    <BookingResultContext.Provider value={value}>
      {children}
      {question && (
        <BookingSourceDialog
          calls={question.calls}
          appointmentIds={question.appointmentIds}
          patient={question.patient}
          centerId={question.centerId}
          onClose={closeQuestion}
        />
      )}
      {result &&
        (result.mode === "upcoming" ? (
          <AppointmentPrintDialog result={result} onClose={() => setResult(null)} />
        ) : (
          <BookingResultDialog result={result} onClose={() => setResult(null)} />
        ))}
    </BookingResultContext.Provider>
  );
}

export function useBookingResult(): BookingResultValue {
  const value = React.useContext(BookingResultContext);
  if (!value) throw new Error("useBookingResult needs a BookingResultProvider (components/app-shell.tsx)");
  return value;
}
