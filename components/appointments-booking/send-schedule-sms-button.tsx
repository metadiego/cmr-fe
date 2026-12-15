"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Message01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/kit/form-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSubmit } from "@/components/kit/use-submit";
import { useCan } from "@/hooks/use-can";
import { sendScheduleSms, type ScheduleSmsResult } from "@/lib/api/comunicaciones";
import type { BookingResult } from "@/lib/agenda/booking/booking-result";
import { parseSmsPhones, qrPhoneUpdate } from "@/lib/agenda/booking/sms-phones";
import { getPaciente, updatePaciente } from "@/lib/api/pacientes";
import { formatPhone } from "@/lib/patients/phone-list";

/**
 * «Enviar por SMS» (handoff sms-citas-agendadas, cmr-be #840): one shared piece for both the
 * just-booked success dialog and «Ya agendadas» — texts the SAME items the sheet would print, via the
 * center's `appointments.schedule` template. The field is prefilled with the patient's number and takes
 * several numbers separated by commas: one send per number. The patient record is touched ONLY when
 * «Válido para auto registro QR» is ticked (see `qrPhoneUpdate`); otherwise the BE uses `phone` only as
 * each send's destination.
 */
export function SendScheduleSmsButton({
  result,
  centerId,
  size = "default",
  variant = "outline",
}: {
  result: BookingResult;
  centerId?: string | null;
  /** The compact lists (patient rail, «Ya agendadas») want it the size of their own row buttons. */
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const t = useTranslations("appointmentsBooking.result");
  const { can } = useCan();
  const [open, setOpen] = React.useState(false);
  const [phone, setPhone] = React.useState("");
  // «Válido para auto registro QR» (owner, 05-dic-2026): optional; ticked, the first number is saved
  // as the patient's main phone before sending (patient edits are change-logged, so it can be undone).
  const [qrValid, setQrValid] = React.useState(false);

  const items = result.items.flatMap((i) => (i.id ? [{ kind: i.kind, id: i.id }] : []));
  const patientId = result.patient.id;
  const knownPhone = formatPhone(result.patient.phone) ?? "";
  const phones = parseSmsPhones(phone);

  // Prefilled from the patient's own number every time the popover opens, never once at mount
  // (`result` is rebuilt on each render by the callers, so a stale closure would show nothing).
  const openPopover = (o: boolean) => {
    if (o) {
      setPhone(knownPhone);
      setQrValid(false);
    }
    setOpen(o);
  };

  const { submitting, submit } = useSubmit(
    async () => {
      // Saved first: if the patient update fails nothing is sent and the popover keeps what was typed.
      // A save of `phones` replaces the whole list: the stored one is read first so no number is lost.
      if (qrValid && phones.length) {
        const stored = (await getPaciente(patientId!, centerId ?? undefined)).phones;
        // Never a save that would erase the list: a backend without phones (before cmr-be #908) refuses.
        if (!stored) throw new Error("The patient read carries no phone list; nothing was saved or sent.");
        await updatePaciente(patientId!, qrPhoneUpdate(phones, stored)!, centerId ?? undefined);
      }
      // One send per number, in order; an empty field falls back to the patient's own number (BE).
      // A number that errors is reported on its own and does not stop the others.
      const targets: (string | undefined)[] = phones.length > 0 ? phones : [undefined];
      const results: ScheduleSmsResult[] = [];
      for (const p of targets) {
        try {
          results.push(await sendScheduleSms({ patientId: patientId!, items, phone: p }, centerId ?? undefined));
        } catch (e) {
          if (targets.length === 1) throw e;
          const message = e instanceof Error ? e.message : String(e);
          results.push({ status: "fallida", destination: p ?? null, body: "", providerReference: null, error: `${p}: ${message}`, skipped: [] });
        }
      }
      return results;
    },
    {
      onSuccess: (results) => {
        setOpen(false);
        for (const r of results) {
          if (r.status === "enviada") toast.success(t("smsSent", { phone: r.destination ?? "" }));
          else if (r.status === "pendiente") toast.warning(t("smsQueued"));
          else toast.error(t("smsFailed", { message: r.error ?? "" }));
        }
        const skipped = results[0]?.skipped.length ?? 0;
        if (skipped > 0) toast.message(t("smsSkipped", { n: skipped }));
      },
    },
  );

  if (!can("notifications.create") || !patientId || items.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={openPopover}>
      <PopoverTrigger asChild>
        <Button type="button" size={size} variant={variant}>
          <HugeiconsIcon icon={Message01Icon} className={size === "xs" ? "size-3.5" : "size-4"} />
          {t("sendSms")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <Field label={t("smsPhone")} hint={t("smsPhonesHint")} htmlFor="schedule-sms-phone">
          <Input
            id="schedule-sms-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t("smsPhonePlaceholder")}
            disabled={submitting}
          />
        </Field>
        {phones.length > 0 && (
          <label className="mt-2 flex items-start gap-2 text-sm">
            <Checkbox checked={qrValid} onCheckedChange={(v) => setQrValid(v === true)} disabled={submitting} />
            <span>{t("smsQrValid")}</span>
          </label>
        )}
        <Button type="button" className="mt-3 w-full" onClick={() => submit()} disabled={submitting}>
          <HugeiconsIcon icon={Message01Icon} className="size-4" />
          {phones.length > 1 ? t("sendSmsTo", { n: phones.length }) : t("sendSms")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
