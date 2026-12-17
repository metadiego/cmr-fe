"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PatientNotesSection } from "@/components/appointments-day/patient-notes-section";
import { useResource } from "@/hooks/use-resource";
import { listPatientNotes } from "@/lib/api/patient-notes";
import { noteActionKey, notesByVisit, type PatientNote } from "@/lib/appointments-day/patient-notes";

type NotesIndex = { byVisit: ReturnType<typeof notesByVisit>; refresh: () => void };

/** The patient's notes and stage reasons, read once and grouped per appointment/session. */
export function useAppointmentNotes(patientId: string): NotesIndex {
  const res = useResource<PatientNote[]>(() => listPatientNotes(patientId), [patientId]);
  const byVisit = React.useMemo(
    () => notesByVisit(res.state.kind === "ok" ? res.state.data : []),
    [res.state],
  );
  return { byVisit, refresh: res.refresh };
}

// The patient record's Observaciones column (owner, 17-dec-2026): the visit's newest note or reason
// (a cancellation shows its label), and a click opens the ONE notes list (PatientNotesSection) for that
// visit, where more can be added. Handoff motivo-de-cancelacion-en-el-panel.
export function AppointmentNotesCell({
  patientId,
  appointmentId,
  centerId,
  title,
  notes,
}: {
  patientId: string;
  appointmentId: string;
  centerId: string;
  title: string;
  notes: NotesIndex;
}) {
  const t = useTranslations("patients.hub");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const entry = notes.byVisit.get(appointmentId);
  const actionKey = entry ? noteActionKey(entry.latest) : null;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-auto max-w-full justify-start px-2 py-1 text-left font-normal"
        onClick={() => setOpen(true)}
        aria-label={t("notesOpen")}
        title={t("notesOpen")}
      >
        {entry ? (
          <span className="flex min-w-0 items-center gap-1.5">
            {actionKey && <Badge variant="outline" className="shrink-0">{tRoot(actionKey)}</Badge>}
            <span className="truncate">{entry.latest.text}</span>
            {entry.count > 1 && (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t("notesMore", { n: entry.count - 1 })}</span>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">{t("notesAdd")}</span>
        )}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) notes.refresh();
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("notesTitle", { visit: title })}</DialogTitle>
          </DialogHeader>
          {open && (
            <PatientNotesSection
              row={{ kind: "medical", id: appointmentId, centerId, patient: { id: patientId } }}
              onlyThisVisit
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
