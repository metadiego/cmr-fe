"use client";

import * as React from "react";

import type { BookingResult } from "@/lib/agenda/booking/booking-result";
import { getMyCallsToday } from "@/lib/api/booking-sources";
import { bookingSourceTargets, type MyCallsToday } from "@/lib/comunicaciones/booking-source";
import { BookingResultDialog } from "./booking-result-dialog";
import { BookingSourceDialog } from "./booking-source-dialog";

// The app-wide booking success dialog (spec §1): mounted once in the shell, so it outlives the form
// that booked (CitaModal and the service form unmount on save) and no screen wires it by hand.
//
// Chained after it: «¿De qué llamada salió esta cita?» (docs/specs/call-analytics-handoff-fe.md).
// The caller's calls are fetched as soon as the result shows, and the question opens when the result
// dialog closes, only if the BE says `ask`. A failed read just means no question: the BE then guesses
// the source, so nothing is lost.

type BookingResultValue = { show: (result: BookingResult) => void };

type SourceQuestion = {
  calls: MyCallsToday;
  appointmentIds: string[];
  patientName: string;
  centerId?: string;
};

const BookingResultContext = React.createContext<BookingResultValue | null>(null);

export function BookingResultProvider({ children }: { children: React.ReactNode }) {
  const [result, setResult] = React.useState<BookingResult | null>(null);
  const [question, setQuestion] = React.useState<SourceQuestion | null>(null);
  // The pending question of the result on screen; the token drops a late answer for an older booking.
  const pending = React.useRef<{ token: number; question: Promise<SourceQuestion | null> } | null>(null);
  const token = React.useRef(0);

  const show = React.useCallback((r: BookingResult) => {
    const mine = ++token.current;
    setResult(r);
    setQuestion(null);
    const ids = bookingSourceTargets(r);
    pending.current =
      ids.length > 0 && r.patient.id
        ? {
            token: mine,
            question: getMyCallsToday(r.patient.id).then(
              (calls) =>
                calls.ask ? { calls, appointmentIds: ids, patientName: r.patient.name, centerId: r.center.id } : null,
              () => null,
            ),
          }
        : null;
  }, []);

  const closeResult = React.useCallback(() => {
    setResult(null);
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    void p.question.then((q) => {
      if (q && p.token === token.current) setQuestion(q);
    });
  }, []);

  const value = React.useMemo<BookingResultValue>(() => ({ show }), [show]);
  return (
    <BookingResultContext.Provider value={value}>
      {children}
      {result && <BookingResultDialog result={result} onClose={closeResult} />}
      {question && (
        <BookingSourceDialog
          calls={question.calls}
          appointmentIds={question.appointmentIds}
          patientName={question.patientName}
          centerId={question.centerId}
          onClose={() => setQuestion(null)}
        />
      )}
    </BookingResultContext.Provider>
  );
}

export function useBookingResult(): BookingResultValue {
  const value = React.useContext(BookingResultContext);
  if (!value) throw new Error("useBookingResult needs a BookingResultProvider (components/app-shell.tsx)");
  return value;
}
