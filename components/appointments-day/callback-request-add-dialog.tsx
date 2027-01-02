"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { createCallbackRequest, type CallbackRequestCategory } from "@/lib/api/callback-requests";
import type { Centro } from "@/lib/api/centers";
import { missingFields } from "@/lib/forms/missing";
import { useSubmit } from "@/components/kit/use-submit";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NO_CENTER = "__none__";

export function CallbackRequestAddDialog({
  centers,
  onClose,
  onChanged,
}: {
  centers: readonly Centro[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("callbackRequests");
  const [number, setNumber] = React.useState("");
  const [name, setName] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [service, setService] = React.useState("");
  const [promisedDate, setPromisedDate] = React.useState("");
  const [centerId, setCenterId] = React.useState(NO_CENTER);
  const [category, setCategory] = React.useState<CallbackRequestCategory>("callback");

  const missing = missingFields([[t("add.number"), !!number.trim()]]);

  const { submitting, submit } = useSubmit(
    () =>
      createCallbackRequest({
        number: number.trim(),
        name: name.trim() || undefined,
        reason: reason.trim() || undefined,
        service: service.trim() || undefined,
        promisedDate: promisedDate || undefined,
        centerId: centerId === NO_CENTER ? undefined : centerId,
        category,
      }),
    {
      successMessage: t("toast.added"),
      onSuccess: () => {
        onClose();
        onChanged();
      },
    },
  );

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={t("add.title")}
      onSubmit={() => submit()}
      submitLabel={t("add.submit")}
      submitting={submitting}
      missing={missing}
    >
      <Field label={t("add.number")} htmlFor="cb-add-number" required>
        <Input id="cb-add-number" inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} />
      </Field>
      <Field label={t("add.name")} htmlFor="cb-add-name">
        <Input id="cb-add-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t("add.reason")} htmlFor="cb-add-reason">
        <Textarea id="cb-add-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Field label={t("add.service")} htmlFor="cb-add-service">
        <Input id="cb-add-service" value={service} onChange={(e) => setService(e.target.value)} />
      </Field>
      <Field label={t("add.category")} htmlFor="cb-add-category">
        <Select value={category} onValueChange={(v) => setCategory(v as CallbackRequestCategory)}>
          <SelectTrigger id="cb-add-category" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="callback">{t("category.callback")}</SelectItem>
            <SelectItem value="management">{t("category.management")}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("add.promisedDate")} htmlFor="cb-add-date">
          <Input id="cb-add-date" type="date" value={promisedDate} onChange={(e) => setPromisedDate(e.target.value)} />
        </Field>
        <Field label={t("add.center")} htmlFor="cb-add-center">
          <Select value={centerId} onValueChange={setCenterId}>
            <SelectTrigger id="cb-add-center" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CENTER}>{t("noCenter")}</SelectItem>
              {centers.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
    </FormDialog>
  );
}
