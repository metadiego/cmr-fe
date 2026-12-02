"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import { crearCitaAgenda, type CreateCitaPayload } from "@/lib/api/citas";
import { getPaciente, type Paciente } from "@/lib/api/pacientes";
import { ApiError } from "@/lib/api/types";
import { CONFIRMATION_DECLINED } from "@/lib/api/confirm-action";
import { apiErrorLabel } from "@/lib/api/errors";
import { parseDayUTC } from "@/lib/format/fecha";
import {
  bookedPatientId,
  classifyRetryError,
  transferPreviewOf,
  transferWarnings,
  type OriginAppointment,
  type PatientTransferPayload,
  type TransferPreview,
} from "@/lib/agenda/patient-transfer";
import { PatientOtherCenterDialog } from "@/components/agenda/patient-other-center-dialog";

type Booked = Awaited<ReturnType<typeof crearCitaAgenda>>;
type Pending = {
  /** Remounts the dialog (clean choices) for every new preview. */
  seq: number;
  preview: TransferPreview;
  payload: CreateCitaPayload;
  centerId?: string;
  resolve: (r: Booked) => void;
  reject: (err: unknown) => void;
};

/**
 * The ONE door every screen books an appointment through (`crearCitaAgenda` + the "patient from another
 * center" flow, cmr-be #803): `create(payload, centerId)` behaves like `crearCitaAgenda`, but a 409
 * PATIENT_IN_OTHER_CENTER opens the dialog and waits; confirming repeats the SAME payload plus
 * `patientTransfer` with the same center. Render `dialog` next to the screen's own dialogs.
 *
 * - Resolves `{ cita, advertencias }` with the two transfer advisories rewritten as readable warnings.
 * - Rejects with CONFIRMATION_DECLINED when the person cancels (screens stay quiet about it).
 * - PATIENT_MOVED_BOOKING_FAILED rejects with «moved; not booked: cause» after `onPatientChanged`: the
 *   patient is now in this center, so the screen's next save is a plain one.
 * - Any other error (the schedule-conflict 400 included) closes the dialog and rejects with it as is.
 * `onPatientChanged(id, patient)`: the patient to keep selected changed (a merge's survivor, or a move);
 * `patient` is read fresh, null if that read failed.
 */
export function useBookAcrossCenters(opts: { onPatientChanged?: (id: string, patient: Paciente | null) => void } = {}) {
  const tRoot = useTranslations();
  const format = useFormatter();
  const [pending, setPending] = React.useState<Pending | null>(null);
  const seq = React.useRef(0);
  const onPatientChanged = opts.onPatientChanged;

  const describe = React.useCallback(
    (a: OriginAppointment) => {
      const d = parseDayUTC(a.date);
      return [d ? format.dateTime(d, "dayMonth") : a.date, a.time?.slice(0, 5), a.typeName].filter(Boolean).join(" ");
    },
    [format],
  );

  const patientChanged = React.useCallback(
    (id: string | null, centerId?: string) => {
      if (!id || !onPatientChanged) return;
      void getPaciente(id, centerId)
        .catch(() => null)
        .then((p) => onPatientChanged(id, p));
    },
    [onPatientChanged],
  );

  const create = React.useCallback(
    async (payload: CreateCitaPayload, centerId?: string): Promise<Booked> => {
      try {
        return await crearCitaAgenda(payload, centerId);
      } catch (err) {
        const preview = transferPreviewOf(err);
        if (!preview) throw err;
        return new Promise<Booked>((resolve, reject) => {
          seq.current += 1;
          setPending({ seq: seq.current, preview, payload, centerId, resolve, reject });
        });
      }
    },
    [],
  );

  const confirm = React.useCallback(
    async (p: Pending, patientTransfer: PatientTransferPayload) => {
      try {
        const res = await crearCitaAgenda({ ...p.payload, patientTransfer }, p.centerId);
        const bookedFor = bookedPatientId(res.advertencias, res.cita?.patientId);
        if (bookedFor && bookedFor !== p.payload.patientId) patientChanged(bookedFor, p.centerId);
        setPending(null);
        p.resolve({ cita: res.cita, advertencias: transferWarnings(res.advertencias, p.preview, describe) });
      } catch (err) {
        const failure = classifyRetryError(err);
        switch (failure.kind) {
          case "reopen":
            // Moved to a third center meanwhile: nothing moved; ask again over the current preview.
            seq.current += 1;
            setPending({ ...p, seq: seq.current, preview: failure.preview });
            return;
          case "declined":
            return; // «Cancelar» on the merge confirmation: the dialog stays as it was
          case "inDialog":
            throw err; // the dialog shows it and stays usable
          case "movedBookingFailed": {
            setPending(null);
            patientChanged(failure.patientId, p.centerId);
            const cause = apiErrorLabel(new ApiError(failure.cause.code, failure.cause.message, 409, undefined, failure.cause.labelKey), tRoot);
            p.reject(new Error(tRoot("appointments.patientMovedBookingFailed", { cause })));
            return;
          }
          default:
            setPending(null);
            p.reject(err);
        }
      }
    },
    [describe, patientChanged, tRoot],
  );

  const cancel = React.useCallback((p: Pending) => {
    setPending(null);
    p.reject(new ApiError(CONFIRMATION_DECLINED, "Not confirmed", 409));
  }, []);

  const dialog = pending ? (
    <PatientOtherCenterDialog
      key={pending.seq}
      preview={pending.preview}
      onCancel={() => cancel(pending)}
      onConfirm={(transfer) => confirm(pending, transfer)}
    />
  ) : null;

  return { create, dialog };
}
