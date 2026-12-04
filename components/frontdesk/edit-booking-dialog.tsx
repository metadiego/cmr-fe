"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";

import {
  getEditBookingFields,
  saveEditBooking,
  type EditBookingField,
  type EditBookingInfo,
} from "@/lib/api/frontdesk-booking";
import { editBookingChanges } from "@/lib/frontdesk/edit-booking-changes";
import { warningText } from "@/lib/frontdesk/avisos";
import { ApiError, type ApiWarning } from "@/lib/api/types";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const SIN_VALOR = "__none__"; // Radix no admite value="" (igual que row-menu.tsx)

// Error codes the BE throws on PATCH .../booking (handoff corregir-cita-agendada), mapped to the same
// explanations the panel already gives from the GET's `reason` (attended/closed arrive here too, as a
// race: the row changed between opening the dialog and saving).
const ERROR_KEYS: Record<string, string> = {
  FRONTDESK_BOOKING_ALREADY_ATTENDED: "editBooking.attended",
  FRONTDESK_BOOKING_NOT_LIVE: "editBooking.notLive",
  FRONTDESK_BOOKING_FIELD_NOT_EDITABLE: "editBooking.fieldNotEditable",
  FRONTDESK_BOOKING_VALUE_NOT_AN_OPTION: "editBooking.valueNotAnOption",
};

function fieldShown(f: EditBookingField, edited: Record<string, number | string | null>): string {
  if (f.column in edited) {
    const v = edited[f.column];
    return v == null ? "" : String(v);
  }
  return f.value == null ? "" : String(f.value);
}

/**
 * Shared "Corregir cita" panel (one component, not one per screen — handoff corregir-cita-agendada):
 * fields painted from GET .../booking, Save sends only what changed. Used from the deprecated-free
 * patient-desk pending rows (RowMenu's ⋮) and from "Ya agendadas" (PatientBookedList).
 */
export function EditBookingDialog({
  sessionId,
  centerId,
  open,
  onOpenChange,
  onSaved,
  canRepair,
  onRepair,
}: {
  sessionId: string | null;
  centerId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  /** Attended fallback (handoff §4): offers the EXISTING repair flow, never a copy of it. */
  canRepair?: boolean;
  onRepair?: () => void;
}) {
  const t = useTranslations("frontdesk");
  const tRoot = useTranslations();

  const res = useResource<EditBookingInfo | null>(
    () => (open && sessionId ? getEditBookingFields(sessionId, centerId) : Promise.resolve(null)),
    [open, sessionId, centerId],
  );
  const info = res.state.kind === "ok" ? res.state.data : null;

  // Clean slate every time the panel opens (a different session, or the same one reopened) — adjusted
  // during render (useDialogForm), never via a setState-in-effect.
  const [local, setLocal] = useDialogForm(
    () => ({
      edited: {} as Record<string, number | string | null>,
      warnings: [] as ApiWarning[],
      saveError: null as string | null,
    }),
    open,
    sessionId,
  );
  const { edited, warnings, saveError } = local;
  const setEdited = (patch: (m: Record<string, number | string | null>) => Record<string, number | string | null>) =>
    setLocal((s) => ({ ...s, edited: patch(s.edited) }));

  const { submitting, submit } = useSubmit(
    async () => {
      if (!info || !sessionId) return [] as ApiWarning[];
      const values = editBookingChanges(info.fields, edited);
      return saveEditBooking(sessionId, values, centerId);
    },
    {
      onSuccess: (w) => {
        setLocal((s) => ({ ...s, saveError: null, warnings: w }));
        onSaved();
        if (w.length === 0) onOpenChange(false);
      },
      onError: (err) => {
        const key = err instanceof ApiError ? ERROR_KEYS[err.code] : undefined;
        if (!key) return false; // unmapped — the generic error toast explains it
        setLocal((s) => ({ ...s, saveError: t(key) }));
        return true;
      },
    },
  );

  const changes = info ? editBookingChanges(info.fields, edited) : {};
  const nothingToChange = !!info && info.editable && Object.keys(changes).length === 0;
  const offerRepair = !!info && !info.editable && !!canRepair && !!onRepair;
  const reason = !info
    ? null
    : !info.editable
      ? t(info.reason === "attended" ? "editBooking.attended" : "editBooking.notLive")
      : nothingToChange
        ? t("editBooking.nothingToChange")
        : null;
  // The Repair hand-off button is itself the valid action here — it must stay ENABLED even though
  // nothing can be saved in THIS panel; only the no-repair / nothing-to-change cases truly block.
  const blocked = !info || nothingToChange || (!info.editable && !offerRepair);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={t("corregirTitle")}
      onSubmit={() => submit()}
      submitting={submitting}
      blocked={blocked}
      reason={reason}
      actions={offerRepair ? [{ label: t("reparar"), onClick: () => { onOpenChange(false); onRepair!(); } }] : undefined}
    >
      {info?.editable &&
        info.fields.map((f) =>
          f.type === "select" ? (
            <Field key={f.column} label={f.label} htmlFor={`edit-booking-${f.column}`}>
              <Select
                value={fieldShown(f, edited) || SIN_VALOR}
                onValueChange={(v) => setEdited((m) => ({ ...m, [f.column]: v === SIN_VALOR ? null : v }))}
              >
                <SelectTrigger id={`edit-booking-${f.column}`} className="w-full">
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SIN_VALOR}>—</SelectItem>
                  {(f.options ?? []).map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : (
            <Field key={f.column} label={f.label} htmlFor={`edit-booking-${f.column}`}>
              <Input
                id={`edit-booking-${f.column}`}
                inputMode="decimal"
                className="text-right tabular-nums"
                value={fieldShown(f, edited)}
                onChange={(e) => {
                  const raw = e.target.value;
                  setEdited((m) => ({ ...m, [f.column]: raw.trim() === "" ? null : Number(raw) }));
                }}
              />
            </Field>
          ),
        )}
      {saveError && (
        <Alert variant="destructive">
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}
      {/* Non-blocking slot warnings (handoff: amarillo, con ícono, nunca un toast que se cierra solo —
          la corrección ya quedó guardada cuando estos llegan). */}
      {warnings.length > 0 && (
        <Alert variant="warning">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertDescription>
            {warnings.map((w, i) => (
              <p key={i}>{warningText(w, tRoot)}</p>
            ))}
          </AlertDescription>
        </Alert>
      )}
    </FormDialog>
  );
}
