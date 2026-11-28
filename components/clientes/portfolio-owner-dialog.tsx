"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { listPersonalAll } from "@/lib/api/personal";
import { setPatientOwner } from "@/lib/api/patient-portfolio";
import { missingFields } from "@/lib/forms/missing";
import { NO_OWNER, NOTE_MIN_LENGTH, ownerChangeCheck, ownerIdToSend } from "@/lib/pacientes/portfolio-owner";
import { useResource } from "@/hooks/use-resource";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

// «Cambiar dueño» of ONE patient (patients.portfolio.transfer in the patient's center): an active staff
// member of that center, or nobody, with a written note. Spec docs/specs/patient-portfolio-owner.md.
export function PortfolioOwnerDialog({
  open,
  onOpenChange,
  patientId,
  centerId,
  current,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  patientId: string;
  centerId?: string;
  current: { id: string | null; name: string | null };
  onDone: () => void;
}) {
  const t = useTranslations("patients.portfolio");
  const [f, set] = useDialogForm(() => ({ owner: "", note: "" }), open, patientId);
  // The active staff of the patient's center (the list excludes inactive people: the BE refuses them).
  const staffRes = useResource(
    () =>
      open
        ? listPersonalAll({}, centerId).then((list) =>
            list
              .map((p) => ({ id: p.id, name: [p.name, p.lastName].filter(Boolean).join(" ") }))
              .filter((p) => p.name)
              .sort((a, b) => a.name.localeCompare(b.name)),
          )
        : Promise.resolve([]),
    [open, centerId],
  );
  const staff = staffRes.state.kind === "ok" ? staffRes.state.data : [];
  const c = ownerChangeCheck({ ...f, currentOwnerId: current.id });
  const saving = useSubmit(
    () => setPatientOwner(patientId, { ownerId: ownerIdToSend(f.owner), note: f.note.trim() }, centerId),
    {
      onSuccess: () => {
        toast.success(t("changed"));
        onOpenChange(false);
        onDone();
      },
    },
  );
  const missing = missingFields([
    [t("newOwner"), c.filled.owner],
    [t("note"), c.filled.note],
  ]);
  const reason = c.sameOwner
    ? t("sameOwnerHint")
    : c.shortNote
      ? t("noteMinHint", { min: NOTE_MIN_LENGTH })
      : staffRes.state.kind === "fail"
        ? t("staffFailed")
        : null;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={t("changeTitle")}
      description={t("currentOwnerLine", { name: current.name ?? t("noOwner") })}
      onSubmit={() => saving.submit()}
      submitting={saving.submitting}
      missing={missing}
      reason={reason}
      blocked={c.sameOwner || c.shortNote}
    >
      <Field label={t("newOwner")} htmlFor="portfolio-owner" required>
        <Select value={f.owner} onValueChange={(v) => set({ owner: v })}>
          <SelectTrigger id="portfolio-owner" className="w-full">
            <SelectValue placeholder={staffRes.state.kind === "loading" ? t("loadingStaff") : t("chooseOwner")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_OWNER}>{t("noOwner")}</SelectItem>
            {staff.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label={t("note")} htmlFor="portfolio-note" required hint={t("noteHint")}>
        <Textarea
          id="portfolio-note"
          value={f.note}
          maxLength={500}
          rows={3}
          onChange={(e) => set({ note: e.target.value })}
        />
      </Field>
    </FormDialog>
  );
}
