"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";

import { postSwitchboardChange, type SwitchboardHoliday } from "@/lib/api/callcenter-switchboards";
import { switchboardHolidayDate, switchboardMonthDate } from "@/lib/comunicaciones/switchboard";
import { toastError } from "@/lib/api/errors";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, EmptyState } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/kit/field";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function SwitchboardHolidays({
  pbx,
  holidays,
  onChanged,
}: {
  pbx: string;
  holidays: readonly SwitchboardHoliday[];
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  const tRoot = useTranslations();
  const format = useFormatter();
  const confirm = useConfirm();
  const [busyIndex, setBusyIndex] = React.useState<number | null>(null);

  async function remove(h: SwitchboardHoliday) {
    const ok = await confirm({ title: t("remove"), description: h.name });
    if (!ok) return;
    setBusyIndex(h.index);
    try {
      await postSwitchboardChange(pbx, "holiday_remove", { index: h.index });
      toast.success(t("holidayRemoved"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusyIndex(null);
    }
  }

  return (
    <Panel title={t("holidaysTitle")}>
      <div className="space-y-4">
        {holidays.length === 0 ? (
          <EmptyState>{t("holidaysEmpty")}</EmptyState>
        ) : (
          <ul className="divide-y">
            {holidays.map((h) => (
              <li key={h.index} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="tabular-nums">{format.dateTime(switchboardHolidayDate(h), h.year ? "dayMonthYear" : "dayMonth")}</span>
                  {!h.year && <span className="text-muted-foreground"> · {t("holidayEveryYear")}</span>}
                  <span className="ml-2 font-medium">{h.name}</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("remove")}
                  title={t("remove")}
                  disabled={busyIndex === h.index}
                  onClick={() => remove(h)}
                >
                  <HugeiconsIcon icon={Delete02Icon} className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <AddHolidayForm pbx={pbx} onChanged={onChanged} />
      </div>
    </Panel>
  );
}

function AddHolidayForm({ pbx, onChanged }: { pbx: string; onChanged: () => void }) {
  const t = useTranslations("callcenter.switchboard");
  const format = useFormatter();
  const [name, setName] = React.useState("");
  const [month, setMonth] = React.useState("1");
  const [day, setDay] = React.useState("1");
  const [everyYear, setEveryYear] = React.useState(true);
  const [year, setYear] = React.useState(String(new Date().getFullYear()));

  const { submitting, submit } = useSubmit(
    async () => {
      await postSwitchboardChange(pbx, "holiday_add", {
        name: name.trim(),
        month: Number(month),
        day: Number(day),
        ...(everyYear ? {} : { year: Number(year) }),
      });
    },
    {
      successMessage: t("holidayAdded"),
      onSuccess: () => {
        setName("");
        onChanged();
      },
    },
  );

  const canSubmit = !!name.trim() && Number(day) >= 1 && Number(day) <= 31;

  return (
    <div className="flex flex-wrap items-end gap-3 border-t pt-4">
      <Field label={t("holidayName")} htmlFor="sw-holiday-name" className="w-48">
        <Input id="sw-holiday-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t("holidayMonth")} htmlFor="sw-holiday-month" className="w-auto">
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger id="sw-holiday-month" className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTHS.map((m) => (
              <SelectItem key={m} value={String(m)}>
                {format.dateTime(switchboardMonthDate(m), "monthShort")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label={t("holidayDay")} htmlFor="sw-holiday-day" className="w-auto">
        <Input id="sw-holiday-day" type="number" min={1} max={31} className="w-20" value={day} onChange={(e) => setDay(e.target.value)} />
      </Field>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <Checkbox checked={everyYear} onCheckedChange={(v) => setEveryYear(v === true)} />
        {t("holidayEveryYear")}
      </label>
      {!everyYear && (
        <Field label={t("holidayYear")} htmlFor="sw-holiday-year" className="w-auto">
          <Input id="sw-holiday-year" type="number" className="w-24" value={year} onChange={(e) => setYear(e.target.value)} />
        </Field>
      )}
      <Button size="sm" disabled={!canSubmit || submitting} onClick={() => submit()}>
        <HugeiconsIcon icon={Add01Icon} className="size-4" />
        {t("holidayAdd")}
      </Button>
    </div>
  );
}
