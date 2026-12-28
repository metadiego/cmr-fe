"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon, Cancel01Icon, UserSwitchIcon, Calendar03Icon, UserBlock02Icon } from "@hugeicons/core-free-icons";

import {
  postMissedAssignmentContacted,
  postMissedAssignmentDone,
  postMissedAssignmentNotInterested,
  putMissedAssignment,
  type MissedAssignedByOperator,
  type MissedAssignedItem,
} from "@/lib/api/callcenter-missed-assigned";
import { canMarkNotInterested } from "@/lib/comunicaciones/callcenter-dashboard";
import { apiErrorLabel } from "@/lib/api/errors";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/kit/field";
import { CallcenterRecoveryCallbackButton } from "./callcenter-recovery-callback-button";
import { CallcenterMissedAssignedHistoryButton } from "./callcenter-missed-assigned-history";

// Handoff "perdidas asignadas" (cmr-be #900): the four row actions, shown only on a PENDING row. A
// row's `assignmentId` is `null` on the rare case nobody was available to assign it to — Contactado/
// Cerrar/Reasignar all need it, Devolver does not (it only needs `callbackCallId`). None of these fire
// on bare Enter (rule 8): each is its own explicit button or popover-confirm, never inside a <form>.
// Contactado/Cerrar are correctable status changes, not destructive, so a lightweight popover (Cerrar)
// or a direct click (Contactado) is enough — no blocking useConfirm() on top.
export function MissedAssignedRowActions({
  item,
  canAssign,
  operators,
  allowBook,
  onDone,
  onBook,
}: {
  item: MissedAssignedItem;
  canAssign: boolean;
  operators: MissedAssignedByOperator[];
  allowBook: boolean;
  onDone: () => void;
  onBook?: () => void;
}) {
  const t = useTranslations("callcenter");

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {item.status === "pending" && (
        <>
          {allowBook && item.patientId && (
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/scheduling/appointments?patient=${encodeURIComponent(item.patientId)}`}
                onClick={() => onBook?.()}
              >
                <HugeiconsIcon icon={Calendar03Icon} className="size-3.5" />
                {t("missed.action.book")}
              </Link>
            </Button>
          )}
          <CallcenterRecoveryCallbackButton item={item} onDone={onDone} />
          <ContactedButton item={item} onDone={onDone} />
          <DoneButton item={item} onDone={onDone} />
          {canAssign && <ReassignButton item={item} operators={operators} onDone={onDone} />}
        </>
      )}
      {canMarkNotInterested(item.status) && <NotInterestedButton item={item} onDone={onDone} />}
      <CallcenterMissedAssignedHistoryButton item={item} />
    </div>
  );
}

function ContactedButton({ item, onDone }: { item: MissedAssignedItem; onDone: () => void }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const [busy, setBusy] = React.useState(false);

  async function fire() {
    setBusy(true);
    try {
      await postMissedAssignmentContacted(item.assignmentId!);
      toast.success(t("missed.action.contacted"));
    } catch (err) {
      // The 409 MISSED_NUMBER_ALREADY_CONTACTED case explicitly reloads too (handoff) — simplest done
      // in `finally` below, same as every other outcome.
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <Tooltip content={t("missed.action.contacted_hint")}>
      <Button variant="outline" size="sm" disabled={busy || !item.assignmentId} onClick={fire}>
        <HugeiconsIcon icon={Tick02Icon} className="size-3.5" />
        {t("missed.action.contacted")}
      </Button>
    </Tooltip>
  );
}

function DoneButton({ item, onDone }: { item: MissedAssignedItem; onDone: () => void }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function fire() {
    setBusy(true);
    try {
      await postMissedAssignmentDone(item.assignmentId!, note.trim() || undefined);
      toast.success(t("missed.action.doneToast"));
      setOpen(false);
      onDone();
    } catch (err) {
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={!item.assignmentId}>
          <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
          {t("missed.action.done")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3">
        <Field label={t("missed.doneNoteLabel")} htmlFor="missed-done-note">
          <Textarea id="missed-done-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
        </Field>
        <Button size="sm" className="w-full" disabled={busy} onClick={fire}>
          {t("missed.action.done")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function NotInterestedButton({ item, onDone }: { item: MissedAssignedItem; onDone: () => void }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function fire() {
    setBusy(true);
    try {
      await postMissedAssignmentNotInterested(item.assignmentId!, note.trim() || undefined);
      toast.success(t("missed.action.notInterestedToast"));
      setOpen(false);
      onDone();
    } catch (err) {
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={!item.assignmentId}>
          <HugeiconsIcon icon={UserBlock02Icon} className="size-3.5" />
          {t("missed.action.notInterested")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3">
        <p className="text-xs text-muted-foreground">{t("missed.action.notInterested_hint")}</p>
        <Field label={t("missed.notInterestedNoteLabel")} htmlFor="missed-not-interested-note">
          <Textarea
            id="missed-not-interested-note"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 500))}
            rows={3}
            maxLength={500}
          />
        </Field>
        <Button size="sm" className="w-full" disabled={busy} onClick={fire}>
          {t("missed.action.notInterested")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function ReassignButton({
  item,
  operators,
  onDone,
}: {
  item: MissedAssignedItem;
  operators: MissedAssignedByOperator[];
  onDone: () => void;
}) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const [staffId, setStaffId] = React.useState(item.assignee?.staffId ?? "");
  const [busy, setBusy] = React.useState(false);

  async function fire() {
    if (!staffId) return;
    setBusy(true);
    try {
      await putMissedAssignment(item.assignmentId!, staffId);
      toast.success(t("missed.action.reassignToast"));
      setOpen(false);
      onDone();
    } catch (err) {
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={!item.assignmentId}>
          <HugeiconsIcon icon={UserSwitchIcon} className="size-3.5" />
          {t("missed.action.reassign")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-3">
        <Field label={t("missed.action.reassign")} htmlFor="missed-reassign-staff">
          <Select value={staffId} onValueChange={setStaffId}>
            <SelectTrigger id="missed-reassign-staff"><SelectValue /></SelectTrigger>
            <SelectContent>
              {operators.map((o) => (
                <SelectItem key={o.staffId} value={o.staffId}>
                  {o.staffName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button size="sm" className="w-full" disabled={busy || !staffId} onClick={fire}>
          {t("missed.action.reassign")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
