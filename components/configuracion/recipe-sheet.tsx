"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { putRecipe, type RecipeView, type SpotPool } from "@/lib/api/availability-model";
import type { CatalogFunction } from "@/lib/api/functions";
import type { PersonalEnAlcance } from "@/lib/api/personal";
import { ApiError } from "@/lib/api/types";
import { functionLabel } from "@/lib/personal/functions";
import { missingFields } from "@/lib/forms/missing";
import { EMPTY_NEED, problemKeys, recipeBody, recipeInvalid, recipeMissing, recipeToForm, type NeedForm, type RecipeForm } from "@/lib/resources/recipe-form";
import { FormSheet } from "@/components/kit/form-sheet";
import { Field } from "@/components/kit/field";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { RecipeNeedRow, staffName } from "@/components/configuracion/recipe-need-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NO_POOL = "__none__";

// Edit the WHOLE recipe of one therapy (PUT replaces it, needs included). A 400 RECIPE_INVALID lists
// every problem inside the sheet, with the culprit functions / people named; the form keeps what was typed.
export function RecipeSheet({
  row,
  therapy,
  centerId,
  pools,
  catalog,
  staff,
  onClose,
  onSaved,
}: {
  row: RecipeView;
  therapy: string;
  centerId: string;
  pools: readonly SpotPool[];
  catalog: readonly CatalogFunction[];
  staff: readonly PersonalEnAlcance[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("resources.setup.recipes");
  const tRoot = useTranslations();
  const [form, setForm] = useDialogForm<RecipeForm>(() => recipeToForm(row.recipe), true, row.serviceId);
  const [problems, setProblems] = React.useState<string[]>([]);

  const labels = { minutes: t("missing.minutes"), pool: t("missing.pool"), needs: t("missing.needs"), needTarget: t("missing.needTarget") };
  const missing = missingFields(recipeMissing(form).map((k) => [labels[k], false] as const));
  const invalid = recipeInvalid(form);
  const fnNames = (slugs: unknown) =>
    (Array.isArray(slugs) ? slugs : [])
      .map((s) => {
        const f = catalog.find((c) => c.slug === s);
        return f ? functionLabel(f, tRoot) : String(s);
      })
      .join(", ");

  const setNeed = (i: number, patch: Partial<NeedForm>) => setForm((f) => ({ ...f, needs: f.needs.map((n, idx) => (idx === i ? { ...n, ...patch } : n)) }));
  const removeNeed = (i: number) => setForm((f) => ({ ...f, needs: f.needs.filter((_, idx) => idx !== i) }));
  const addNeed = () => setForm((f) => ({ ...f, needs: [...f.needs, { ...EMPTY_NEED }] }));

  const { submitting, submit } = useSubmit(
    () => {
      setProblems([]);
      return putRecipe(row.serviceId, recipeBody(form), centerId);
    },
    {
      successMessage: t("saved"),
      onSuccess: onSaved,
      onError: (err) => {
        if (!(err instanceof ApiError) || err.code !== "RECIPE_INVALID") return false;
        const people = (Array.isArray(err.data?.staffIds) ? err.data.staffIds : [])
          .map((id) => staff.find((p) => p.id === id))
          .filter((p): p is PersonalEnAlcance => !!p)
          .map(staffName)
          .join(", ");
        setProblems(
          problemKeys(err.data, "resources.recipe.problem").map((k) =>
            k.endsWith(".staffNotInCenter") && people ? `${tRoot(k)} (${people})` : tRoot(k, { functions: fnNames(err.data?.functions) }),
          ),
        );
        toast.error(tRoot("resources.recipe.invalid"));
        return true;
      },
    },
  );

  // A retired pool the recipe still points at stays listed (named as retired), never silently dropped.
  const current = pools.find((p) => p.id === form.poolId);
  const poolOptions = pools.filter((p) => p.active || p.id === form.poolId);

  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={t("sheetTitle", { therapy })}
      description={t("sheetHint")}
      onSubmit={() => submit()}
      submitting={submitting}
      missing={missing}
      blocked={invalid != null}
      reason={invalid ? tRoot(`resources.recipe.problem.${invalid}`) : null}
      notice={
        problems.length > 0 ? (
          <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <p className="font-medium">{tRoot("resources.recipe.invalid")}</p>
            <ul className="mt-1 list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        ) : undefined
      }
    >
      <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
        <Field label={t("fMinutes")} htmlFor="recipe-minutes" required hint={t("fMinutesHint")}>
          <Input id="recipe-minutes" value={form.minutes} onChange={(e) => setForm({ minutes: e.target.value })} inputMode="numeric" className="tabular-nums" />
        </Field>
        <Field label={t("fPer")} htmlFor="recipe-per">
          <Select value={form.per} onValueChange={(v) => setForm({ per: v as RecipeForm["per"] })}>
            <SelectTrigger id="recipe-per" className="h-9 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="session">{t("per.session")}</SelectItem>
              <SelectItem value="area">{t("per.area")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field label={t("fPool")} htmlFor="recipe-pool" required={form.staff === "nobody"}>
        <Select value={form.poolId || NO_POOL} onValueChange={(v) => setForm({ poolId: v === NO_POOL ? "" : v })}>
          <SelectTrigger id="recipe-pool" className="h-9 w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_POOL}>{t("noPoolOption")}</SelectItem>
            {poolOptions.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.active ? `${p.name} · ${p.spots}` : t("retiredPool", { name: p.name })}
              </SelectItem>
            ))}
            {form.poolId && !current && <SelectItem value={form.poolId}>{form.poolId}</SelectItem>}
          </SelectContent>
        </Select>
      </Field>
      <Field label={t("fStaff")} hint={t(`staffHelp.${form.staff}`)}>
        <SegmentedControl
          ariaLabel={t("fStaff")}
          value={form.staff}
          onChange={(staff) => setForm({ staff })}
          options={[
            { value: "needs", label: t("staff.needs") },
            { value: "nobody", label: t("staff.nobody") },
            { value: "undecided", label: t("staff.undecided") },
          ]}
        />
      </Field>
      {form.staff !== "nobody" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{t("needs")}</p>
            <Button type="button" variant="outline" size="sm" onClick={addNeed}>{t("addNeed")}</Button>
          </div>
          {form.needs.map((n, i) => (
            <RecipeNeedRow key={i} index={i} need={n} onChange={(p) => setNeed(i, p)} onRemove={() => removeNeed(i)} catalog={catalog} staff={staff} />
          ))}
        </div>
      )}
      <label className="flex items-start justify-between gap-4 rounded-md bg-muted/30 p-3">
        <span className="space-y-0.5">
          <span className="block text-sm font-medium">{t("fActive")}</span>
          <span className="block text-xs text-muted-foreground">{t("fActiveHint")}</span>
        </span>
        <Switch checked={form.active} onCheckedChange={(active) => setForm({ active })} />
      </label>
    </FormSheet>
  );
}
