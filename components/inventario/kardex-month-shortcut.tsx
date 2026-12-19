"use client";

import { useFormatter, useTranslations } from "next-intl";

import { kardexMonthOf, kardexMonthOptions, kardexMonthRange } from "@/lib/inventory/kardex";
import { parseDayUTC, todayPR } from "@/lib/format/fecha";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Owner, 19-dic-2026: a shortcut to pick a whole month next to Desde/Hasta. Picking one sets both
// dates (the current month stops at today); a hand-typed range that is not a whole month shows empty.
export function KardexMonthShortcut({ from, to, onRange }: { from: string; to: string; onRange: (r: { from: string; to: string }) => void }) {
  const t = useTranslations("inventoryKardex");
  const format = useFormatter();
  const today = todayPR();
  const value = kardexMonthOf(from, to, today) ?? "";
  const label = (ym: string) => format.dateTime(parseDayUTC(`${ym}-15`) ?? new Date(`${ym}-15`), "monthYear");

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="kardex-month">{t("month")}</Label>
      <Select value={value} onValueChange={(ym) => onRange(kardexMonthRange(ym, today))}>
        <SelectTrigger id="kardex-month" className="h-9 w-40">
          <SelectValue placeholder={t("monthPlaceholder")} />
        </SelectTrigger>
        <SelectContent>
          {kardexMonthOptions(today).map((ym) => (
            <SelectItem key={ym} value={ym}>
              {label(ym)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
