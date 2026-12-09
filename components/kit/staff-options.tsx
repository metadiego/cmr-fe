"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { missingCurrent, splitHereOthers, type WorksHereMark } from "@/lib/pickers/works-here";
import { SelectGroup, SelectItem, SelectLabel, SelectSeparator } from "@/components/ui/select";

// The ONE way a staff picker lists people (cmr-be PR 3 handoff §1.1): those who work in the picker's center
// first, then «Others with this function» under a separator. The BE already orders the list; this only
// starts the second section at the first «others» row (lib/pickers/works-here.ts). Without the mark (an old
// BE) the list renders exactly as before. lib/pickers/staff-pickers-scan.test.ts fails on a picker that
// bypasses this.

// `T` is any row: the mark is read at runtime, so a list typed as plain `Personal[]` (the BE sends
// `worksHere` all the same) needs no cast at the call site.
interface StaffOptionsProps<T extends object> {
  items: readonly T[];
  value: (item: T) => string;
  label: (item: T) => React.ReactNode;
  /** Options rendered before these ones (e.g. «No doctor»): the separator then goes even with no «here» rows. */
  afterOtherItems?: boolean;
  /**
   * REQUIRED: the record's saved value and the name it carries. When it is not among `items` (someone
   * without the picker's functions now, retired, from another center) it is still listed under «others»,
   * so the select shows the name instead of a blank (owner, 5-dic-2026). This is the ONE place that does
   * it: no screen keeps its own fallback. `null` only for a picker with no saved value (a new record, a
   * chooser); lib/pickers/staff-pickers-scan.test.ts makes each such file say why.
   */
  current: { value: string | null | undefined; label: React.ReactNode } | null;
}

/** Items for a Radix `<SelectContent>`. */
export function StaffSelectItems<T extends object>({ items, value, label, afterOtherItems, current }: StaffOptionsProps<T>) {
  const t = useTranslations("common");
  const { here, others } = splitHereOthers(items as readonly (T & WorksHereMark)[]);
  const extra = missingCurrent(items.map(value), current);
  const item = (x: T) => (
    <SelectItem key={value(x)} value={value(x)}>
      {label(x)}
    </SelectItem>
  );
  return (
    <>
      {here.map(item)}
      {(others.length > 0 || extra) && (
        <>
          {(here.length > 0 || afterOtherItems) && <SelectSeparator />}
          {/* No group padding: the «others» rows line up with the ones above. */}
          <SelectGroup className="p-0">
            <SelectLabel>{t("othersWithFunction")}</SelectLabel>
            {others.map(item)}
            {extra && <SelectItem value={extra.value}>{extra.label}</SelectItem>}
          </SelectGroup>
        </>
      )}
    </>
  );
}

/** `<option>`s for a native `<select>`: the «others» section is an `<optgroup>`. */
export function StaffNativeOptions<T extends object>({ items, value, label, current }: Omit<StaffOptionsProps<T>, "afterOtherItems">) {
  const t = useTranslations("common");
  const { here, others } = splitHereOthers(items as readonly (T & WorksHereMark)[]);
  const extra = missingCurrent(items.map(value), current);
  const option = (x: T) => (
    <option key={value(x)} value={value(x)}>
      {label(x)}
    </option>
  );
  return (
    <>
      {here.map(option)}
      {(others.length > 0 || extra) && (
        <optgroup label={t("othersWithFunction")}>
          {others.map(option)}
          {extra && <option value={extra.value}>{extra.label}</option>}
        </optgroup>
      )}
    </>
  );
}
