"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon } from "@hugeicons/core-free-icons";

import { postSwitchboardChange, type SwitchboardOfficeTime } from "@/lib/api/callcenter-switchboards";
import { SWITCHBOARD_WEEK_DAYS, switchboardWeekdayDate, type SwitchboardWeekDay } from "@/lib/comunicaciones/switchboard";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, EmptyState } from "@/components/kit/panel";
import { TimePicker } from "@/components/ui/time-picker";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/kit/field";
import { cn } from "@/lib/utils";

// "Horario de oficina" block (handoff §design): the office agent decides which tramo applies today,
// this screen only edits the tramos it already has — no add/remove, matching the handoff's own wording
// ("cada tramo... guardar = office_hours"). Each tramo keeps its own index, so saving one never
// touches the others.
export function SwitchboardOfficeHours({
  pbx,
  officeTimes,
  onChanged,
}: {
  pbx: string;
  officeTimes: readonly SwitchboardOfficeTime[];
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <HugeiconsIcon icon={Clock01Icon} className="size-4 text-muted-foreground" />
          {t("officeHoursTitle")}
        </span>
      }
    >
      {officeTimes.length === 0 ? (
        <EmptyState>{t("officeHoursEmpty")}</EmptyState>
      ) : (
        <div className="space-y-4 px-5 py-4">
          {officeTimes.map((ot) => (
            <OfficeTimeRow key={ot.index} pbx={pbx} officeTime={ot} onChanged={onChanged} />
          ))}
        </div>
      )}
    </Panel>
  );
}

function OfficeTimeRow({
  pbx,
  officeTime,
  onChanged,
}: {
  pbx: string;
  officeTime: SwitchboardOfficeTime;
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  const format = useFormatter();
  const [weekDays, setWeekDays] = React.useState<SwitchboardWeekDay[]>(officeTime.weekDays as SwitchboardWeekDay[]);
  const [start, setStart] = React.useState(officeTime.start);
  const [end, setEnd] = React.useState(officeTime.end);

  const dirty = weekDays.length !== officeTime.weekDays.length || weekDays.some((d, i) => d !== officeTime.weekDays[i]) || start !== officeTime.start || end !== officeTime.end;

  const { submitting, submit } = useSubmit(
    async () => {
      await postSwitchboardChange(pbx, "office_hours", { index: officeTime.index, weekDays, start, end });
    },
    { successMessage: t("officeHoursSaved"), onSuccess: onChanged },
  );

  function toggleDay(day: SwitchboardWeekDay) {
    setWeekDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => SWITCHBOARD_WEEK_DAYS.indexOf(a) - SWITCHBOARD_WEEK_DAYS.indexOf(b))));
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap gap-1.5" role="group">
        {SWITCHBOARD_WEEK_DAYS.map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => toggleDay(day)}
            aria-pressed={weekDays.includes(day)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
              weekDays.includes(day)
                ? "border-primary bg-primary/10 text-primary"
                : "border-input bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {format.dateTime(switchboardWeekdayDate(day), "dayWeekdayOnly")}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("officeHoursFrom")} htmlFor={`sw-oh-start-${officeTime.index}`} className="w-auto">
          <TimePicker id={`sw-oh-start-${officeTime.index}`} value={start} onChange={setStart} />
        </Field>
        <Field label={t("officeHoursTo")} htmlFor={`sw-oh-end-${officeTime.index}`} className="w-auto">
          <TimePicker id={`sw-oh-end-${officeTime.index}`} value={end} onChange={setEnd} />
        </Field>
        <Button
          size="sm"
          variant={dirty ? "default" : "outline"}
          disabled={!dirty || submitting || weekDays.length === 0}
          onClick={() => submit()}
        >
          {t("officeHoursSave")}
        </Button>
      </div>
    </div>
  );
}
