"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { listMoneyPickerStaff } from "@/lib/api/personal";
import type { MoneyPicker } from "@/lib/pickers/money-pickers";
import { missingFields } from "@/lib/forms/missing";
import { reassignCheck, reassignOptions, staffName } from "@/lib/facturacion/reassign-user-missing";
import { useResource } from "@/hooks/use-resource";
import { FormDialog } from "@/components/kit/form-dialog";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { Field } from "@/components/kit/field";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";

// «Cambiar usuario» (owner 19-nov-2026: «que cambiar el cajero sea una tarea simple»): one picker of the
// center's staff who may hold that money (`picker`, lib/pickers/money-pickers.ts) and one call — the payment, or the refund with its active reimbursements, moves to
// that cashier without voiding anything (cmr-be #644). Moving money between cashiers' sheets is a cash
// action, so only the button fires it, never Enter. Errors (PAYMENT_NOT_ACTIVE, STAFF_NOT_ACTIVE,
// CASH_PAST_DAY_LOCKED) arrive with their labelKey and the shared toast translates them.
export function ReassignUserDialog({
  open,
  onOpenChange,
  recordId,
  description,
  currentUserId,
  currentUserName,
  centerId,
  save,
  onDone,
  hint,
  picker,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Resets the picker when another payment/refund opens the same dialog. */
  recordId: string;
  /** What is being reassigned, e.g. «Visa · $6740.00». */
  description: string;
  currentUserId?: string | null;
  /** The name the record carries for `currentUserId`: shown even if they are not among the options. */
  currentUserName?: string | null;
  centerId?: string;
  save: (userId: string) => Promise<unknown>;
  onDone: () => void;
  /** Replaces the default hint (the voider of a refund moves the void, not the charge). */
  hint?: string;
  /** Who may be picked: `seller` (a payment's cashier) or `refund` (adds the managers). */
  picker: MoneyPicker;
}) {
  const t = useTranslations("reassignUser");
  const [f, set] = useDialogForm(() => ({ userId: currentUserId ?? "" }), open, recordId);
  const staff = useResource(() => (open ? listMoneyPickerStaff(picker, centerId) : Promise.resolve([])), [open, centerId, picker]);
  const options = reassignOptions(staff.state.kind === "ok" ? staff.state.data : []);
  const picked = options.find((s) => s.id === f.userId);
  const c = reassignCheck(f.userId, currentUserId);

  const saving = useSubmit(() => save(f.userId), {
    onSuccess: () => {
      toast.success(t("done", { name: picked ? staffName(picked) : "" }));
      onOpenChange(false);
      onDone();
    },
  });
  const missing = missingFields([[t("user"), c.filled]]);
  const why = staff.state.kind === "loading" ? t("loadingStaff") : staff.state.kind === "fail" ? t("staffFailed") : c.same ? t("same") : null;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={t("title")}
      description={description}
      onSubmit={() => {}}
      actions={[{ label: t("action"), onClick: () => saving.submit() }]}
      submitting={saving.submitting}
      missing={missing}
      reason={why}
      blocked={!!why}
    >
      <Field label={t("user")} htmlFor="reassign-user" required hint={hint ?? t("hint")}>
        <Select value={f.userId} onValueChange={(v) => set({ userId: v })}>
          <SelectTrigger id="reassign-user" className="w-full">
            <SelectValue placeholder={t("pick")} />
          </SelectTrigger>
          <SelectContent>
            <StaffSelectItems
              items={options}
              value={(s) => s.id}
              label={(s) => staffName(s) || s.id}
              current={{ value: currentUserId, label: currentUserName || currentUserId }}
            />
          </SelectContent>
        </Select>
      </Field>
    </FormDialog>
  );
}
