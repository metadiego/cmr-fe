"use client";

import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon, StarIcon } from "@hugeicons/core-free-icons";

import {
  PHONE_LABELS,
  addRow,
  incompleteRows,
  markPrimary,
  removeRow,
  updateRow,
  type PhoneLabel,
  type PhoneRow,
} from "@/lib/patients/phone-list";
import { PhoneInput } from "@/components/kit/phone-input";
import { RequiredMark } from "@/components/kit/required-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const NO_LABEL = "none";

// A patient's phone list (cmr-be docs/specs/callcenter-redesign.md §1): any number of numbers, one
// primary (reminders, SMS, shown first), an optional label and a WhatsApp switch each. The list rules
// live in lib/patients/phone-list.ts; this only draws them.
export function PhoneListField({
  rows,
  onChange,
  required,
  refusedKey,
}: {
  rows: PhoneRow[];
  onChange: (rows: PhoneRow[]) => void;
  required?: boolean;
  /** The row the backend refused (PATIENT_PHONE_INVALID), marked until it is edited. */
  refusedKey?: string | null;
}) {
  const t = useTranslations("patients.form");
  const incomplete = new Set(incompleteRows(rows));
  const set = (key: string, patch: Parameters<typeof updateRow>[2]) => onChange(updateRow(rows, key, patch));

  return (
    <div className="space-y-2 sm:col-span-2" role="group" aria-labelledby="patient-phones-label">
      <Label id="patient-phones-label">
        <span>
          {t("phones")}
          {required && <RequiredMark />}
        </span>
      </Label>
      <ul className="space-y-2">
        {rows.map((r, i) => {
          const id = `patient-phone-${r.key}`;
          const error = refusedKey === r.key ? t("phoneList.invalid") : incomplete.has(r.key) ? t("phoneList.incomplete") : null;
          const common = {
            id,
            "aria-label": t("phoneList.number", { n: i + 1 }),
            "aria-invalid": !!error || undefined,
            "aria-describedby": error ? `${id}-error` : undefined,
          };
          return (
            <li key={r.key} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {r.national ? (
                  <PhoneInput {...common} className="min-w-44 flex-1" value={r.number} onValueChange={(number) => set(r.key, { number })} />
                ) : (
                  <Input {...common} type="tel" className="min-w-44 flex-1" value={r.number} onChange={(e) => set(r.key, { number: e.target.value })} />
                )}
                <Select
                  value={r.label ?? NO_LABEL}
                  onValueChange={(v) => set(r.key, { label: v === NO_LABEL ? null : (v as PhoneLabel) })}
                >
                  <SelectTrigger className="w-32" aria-label={t("phoneList.label")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_LABEL}>{t("phoneList.noLabel")}</SelectItem>
                    {PHONE_LABELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {t(`phoneList.labels.${l}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <label className="flex h-9 items-center gap-2 text-sm">
                  <Switch checked={r.whatsapp} onCheckedChange={(whatsapp) => set(r.key, { whatsapp })} />
                  {t("whatsapp")}
                </label>
                {r.primary ? (
                  <Badge variant="outline" className="h-9 px-3">
                    {t("phoneList.primary")}
                  </Badge>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onChange(markPrimary(rows, r.key))}
                    aria-label={t("phoneList.makePrimary")}
                    title={t("phoneList.makePrimary")}
                  >
                    <HugeiconsIcon icon={StarIcon} className="size-4" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onChange(removeRow(rows, r.key))}
                  aria-label={t("phoneList.remove")}
                  title={t("phoneList.remove")}
                >
                  <HugeiconsIcon icon={Delete02Icon} className="size-4" />
                </Button>
              </div>
              {error && (
                <p id={`${id}-error`} className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange(addRow(rows))}>
        <HugeiconsIcon icon={Add01Icon} className="size-4" />
        {t("phoneList.add")}
      </Button>
    </div>
  );
}
