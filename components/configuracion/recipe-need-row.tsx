"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import type { CatalogFunction } from "@/lib/api/functions";
import type { PersonalEnAlcance } from "@/lib/api/personal";
import { functionLabel, groupFunctions, offeredFunctions, toggleFunction } from "@/lib/personal/functions";
import type { NeedForm } from "@/lib/resources/recipe-form";
import { Field } from "@/components/kit/field";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";

export const staffName = (p: Pick<PersonalEnAlcance, "name" | "lastName">) => [p.name, p.lastName].filter(Boolean).join(" ");

// One need of a recipe (handoff therapy-availability-setup-handoff.md §1.1): a list of functions the
// person must ALL hold (only active, in-person ones are offered; one already saved stays listed), or one
// named person of the center; plus how many such people and how many patients each serves at once.
export function RecipeNeedRow({
  index,
  need,
  onChange,
  onRemove,
  catalog,
  staff,
}: {
  index: number;
  need: NeedForm;
  onChange: (patch: Partial<NeedForm>) => void;
  onRemove: () => void;
  catalog: readonly CatalogFunction[];
  staff: readonly PersonalEnAlcance[];
}) {
  const t = useTranslations("resources.setup.recipes");
  const tRoot = useTranslations();
  const id = `need-${index}`;
  const offered = offeredFunctions(catalog.filter((f) => f.place === "in_person"), need.functions);
  const { services, tasks } = groupFunctions(offered);
  const saved = staff.find((p) => p.id === need.staffId);
  // Enter in a count must not save the whole recipe (rule 8: inputs inside a form).
  const noEnter = (e: React.KeyboardEvent) => e.key === "Enter" && e.preventDefault();

  const group = (title: string, list: CatalogFunction[]) =>
    list.length > 0 && (
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {list.map((f) => (
            <label key={f.slug} className="flex min-w-0 items-center gap-2 text-sm">
              <Checkbox
                checked={need.functions.includes(f.slug)}
                onCheckedChange={() => onChange({ functions: toggleFunction(need.functions, f.slug) })}
              />
              <span className="truncate" title={functionLabel(f, tRoot)}>{functionLabel(f, tRoot)}</span>
            </label>
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{t("needN", { n: index + 1 })}</p>
        <Button variant="ghost" size="icon" className="size-8" onClick={onRemove} aria-label={t("removeNeed")} title={t("removeNeed")}>
          <HugeiconsIcon icon={Delete02Icon} className="size-4" />
        </Button>
      </div>
      <SegmentedControl
        ariaLabel={t("needN", { n: index + 1 })}
        value={need.kind}
        onChange={(kind) => onChange({ kind })}
        options={[
          { value: "functions", label: t("needKind.functions") },
          { value: "person", label: t("needKind.person") },
        ]}
      />
      {need.kind === "functions" ? (
        <Field label={t("fFunctions")} hint={t("fFunctionsHint")} required>
          <div className="max-h-56 space-y-3 overflow-y-auto rounded-md border bg-card p-3">
            {group(t("groupTasks"), tasks)}
            {group(t("groupServices"), services)}
          </div>
        </Field>
      ) : (
        <Field label={t("fPerson")} htmlFor={`${id}-person`} required>
          <Select value={need.staffId} onValueChange={(v) => onChange({ staffId: v })}>
            <SelectTrigger id={`${id}-person`} className="h-9 w-full"><SelectValue placeholder={t("fPersonPlaceholder")} /></SelectTrigger>
            <SelectContent>
              <StaffSelectItems
                items={staff}
                value={(p) => p.id}
                label={staffName}
                current={{ value: need.staffId, label: saved ? staffName(saved) : t("unknownPerson") }}
              />
            </SelectContent>
          </Select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("fPeople")} htmlFor={`${id}-people`}>
          <Input id={`${id}-people`} value={need.people} onChange={(e) => onChange({ people: e.target.value })} onKeyDown={noEnter} inputMode="numeric" placeholder="1" className="w-24 tabular-nums" />
        </Field>
        <Field label={t("fPatientsPerPerson")} htmlFor={`${id}-ppp`}>
          <Input id={`${id}-ppp`} value={need.patientsPerPerson} onChange={(e) => onChange({ patientsPerPerson: e.target.value })} onKeyDown={noEnter} inputMode="numeric" placeholder="1" className="w-24 tabular-nums" />
        </Field>
      </div>
    </div>
  );
}
