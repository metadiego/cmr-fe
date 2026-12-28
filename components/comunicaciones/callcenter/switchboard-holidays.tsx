"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Calendar03Icon, Delete02Icon, RefreshIcon } from "@hugeicons/core-free-icons";

import {
  postSwitchboardChange,
  syncSwitchboardHolidays,
  type SwitchboardHoliday,
  type SwitchboardHolidaySyncItem,
} from "@/lib/api/callcenter-switchboards";
import { switchboardHolidayDateOrNull, switchboardHumanLabel, switchboardMonthDate } from "@/lib/comunicaciones/switchboard";
import { toastError } from "@/lib/api/errors";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, EmptyState, RecordTable, Th, Td } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/kit/field";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function SwitchboardHolidays({
  pbx,
  holidays,
  holidayCenterId,
  hasState,
  onChanged,
}: {
  pbx: string;
  holidays: readonly SwitchboardHoliday[];
  holidayCenterId: string | null;
  hasState: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  const tRoot = useTranslations();
  const format = useFormatter();
  const confirm = useConfirm();
  const [busyIndex, setBusyIndex] = React.useState<number | null>(null);
  const [syncing, setSyncing] = React.useState(false);

  async function remove(h: SwitchboardHoliday) {
    const ok = await confirm({ title: t("remove"), description: switchboardHumanLabel(h.name) });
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

  function describePlanned(item: SwitchboardHolidaySyncItem): string {
    if (item.kind === "holiday_add") {
      const p = item.params as { name: string; month: number; day: number; year?: number };
      const date = switchboardHolidayDateOrNull(p);
      const dateLabel = date ? format.dateTime(date, p.year ? "dayMonthYear" : "dayMonth") : "—";
      return `+ ${switchboardHumanLabel(p.name)} (${dateLabel})`;
    }
    const p = item.params as { index: number };
    const existing = holidays.find((h) => h.index === p.index);
    return `− ${existing ? switchboardHumanLabel(existing.name) : `#${p.index}`}`;
  }

  async function sync() {
    setSyncing(true);
    let dry;
    try {
      dry = await syncSwitchboardHolidays(pbx, true);
    } catch (err) {
      toastError(err, tRoot);
      setSyncing(false);
      return;
    }
    setSyncing(false);
    if (dry.skipped === "no_holiday_center") { toast.error(t("holidaySyncNoCenter")); return; }
    if (dry.skipped === "no_state") { toast.error(t("holidaySyncNoState")); return; }
    if (dry.planned.length === 0) { toast.success(t("holidaySyncUpToDate")); return; }
    const ok = await confirm({
      title: t("holidaySyncConfirmTitle"),
      description: dry.planned.map(describePlanned).join("\n"),
    });
    if (!ok) return;
    setSyncing(true);
    try {
      await syncSwitchboardHolidays(pbx, false);
      toast.success(t("holidaySync"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <HugeiconsIcon icon={Calendar03Icon} className="size-4 text-muted-foreground" />
          {t("holidaysTitle")}
        </span>
      }
      description={holidayCenterId ? t("holidaySyncDaily") : undefined}
      actions={
        <Button variant="outline" size="sm" disabled={syncing || !hasState} onClick={() => sync()}>
          <HugeiconsIcon icon={RefreshIcon} className="size-4" />
          {t("holidaySync")}
        </Button>
      }
    >
      {holidays.length === 0 ? (
        <EmptyState>{t("holidaysEmpty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("holidayDay")}</Th>
              <Th>{t("holidayName")}</Th>
              <Th right>{""}</Th>
            </>
          }
        >
          {holidays.map((h) => {
            const date = switchboardHolidayDateOrNull(h);
            return (
              <tr key={h.index}>
                <Td className="whitespace-nowrap">
                  <span className="tabular-nums">
                    {date ? (
                      format.dateTime(date, h.year ? "dayMonthYear" : "dayMonth")
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </span>
                  {!h.year && (
                    <Badge variant="outline" className="ml-2">
                      {t("holidayEveryYear")}
                    </Badge>
                  )}
                </Td>
                <Td className="font-medium">{switchboardHumanLabel(h.name)}</Td>
                <Td className="text-right">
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
                </Td>
              </tr>
            );
          })}
        </RecordTable>
      )}
      <AddHolidayForm pbx={pbx} onChanged={onChanged} />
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
    <div className="flex flex-wrap items-end gap-3 border-t px-5 py-4">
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
