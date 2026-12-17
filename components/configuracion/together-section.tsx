"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";

import { listRecipes, listTogether, putTogether, type RecipeView, type TogetherRule } from "@/lib/api/availability-model";
import { getServicios, type Servicio } from "@/lib/api/servicios";
import { ApiError } from "@/lib/api/types";
import { problemKeys } from "@/lib/resources/recipe-form";
import { togetherBody, togetherInvalid, togetherRows } from "@/lib/resources/together-form";
import { useCan } from "@/hooks/use-can";
import { useResource } from "@/hooks/use-resource";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const TOGETHER_CONFIG = "resources.together.config";

// «Together» tab (handoff therapy-availability-setup-handoff.md §1.3, §2.3): which therapies one patient
// may receive at the same time, and the max at once. GLOBAL rules (every center); shown symmetric (the BE
// returns both sides). The rows are the therapies of the center picked on screen. Editing needs
// resources.together.config (no role has it by default): without it the tab is read only. Removing pairs
// or the max answers 428 and apiFetch asks the shared confirmation.
export function TogetherSection({ centerId, centroId }: { centerId: string; centroId?: string }) {
  const t = useTranslations("resources.setup.together");
  const { can } = useCan();
  const canEdit = can(TOGETHER_CONFIG);
  const rules = useResource<TogetherRule[]>(() => listTogether(centerId), [centerId]);
  const recipes = useResource<RecipeView[]>(() => listRecipes(centerId), [centerId]);
  const services = useResource<Servicio[]>(() => getServicios(centroId).catch(() => []), [centroId]);
  const [editing, setEditing] = React.useState<TogetherRule | null>(null);

  if (rules.state.kind === "loading" || recipes.state.kind === "loading")
    return <Panel title={t("title")} description={t("description")}><LoadingPanel rows={6} /></Panel>;
  if (rules.state.kind === "fail") return <ErrorState message={rules.state.message} />;
  if (recipes.state.kind === "fail") return <ErrorState message={recipes.state.message} />;

  const serviceList = services.state.kind === "ok" ? services.state.data : [];
  const nameOf = (slug: string) => serviceList.find((s) => s.slug === slug)?.name ?? slug;
  const centerSlugs = recipes.state.data.map((r) => r.serviceSlug);
  const rows = togetherRows(centerSlugs, rules.state.data);

  return (
    <>
      <Panel title={t("title")} description={canEdit ? t("description") : `${t("description")} ${t("readOnly")}`}>
        {rows.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colTherapy")}</Th>
                <Th>{t("colWith")}</Th>
                <Th right>{t("colMax")}</Th>
                {canEdit && <Th><span className="sr-only">{t("colActions")}</span></Th>}
              </>
            }
          >
            {rows.map((r) => (
              <tr key={r.serviceSlug}>
                <Td>
                  <div className="font-medium">{nameOf(r.serviceSlug)}</div>
                  {!centerSlugs.includes(r.serviceSlug) && <Badge variant="outline" className="mt-1">{t("notHere")}</Badge>}
                </Td>
                <Td>
                  {r.with.length === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">{r.with.map((s) => <Badge key={s} variant="outline">{nameOf(s)}</Badge>)}</div>
                  )}
                </Td>
                <Td className="text-right tabular-nums">{r.maxAtOnce ?? <span className="text-muted-foreground">—</span>}</Td>
                {canEdit && (
                  <Td className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={t("colActions")} title={t("colActions")}>
                          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(r)}>{t("edit")}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </Td>
                )}
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>
      {editing && (
        <TogetherDialog
          key={editing.serviceSlug}
          rule={editing}
          options={centerSlugs.filter((s) => s !== editing.serviceSlug)}
          nameOf={nameOf}
          centerId={centerId}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            // Symmetric: the partners' rows changed too.
            rules.refresh();
          }}
        />
      )}
    </>
  );
}

function TogetherDialog({
  rule,
  options,
  nameOf,
  centerId,
  onClose,
  onSaved,
}: {
  rule: TogetherRule;
  options: string[];
  nameOf: (slug: string) => string;
  centerId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("resources.setup.together");
  const tRoot = useTranslations();
  const [form, setForm] = useDialogForm(() => ({ with: rule.with, max: rule.maxAtOnce != null ? String(rule.maxAtOnce) : "" }), true, rule.serviceSlug);
  const [query, setQuery] = React.useState("");
  const problem = togetherInvalid(rule.serviceSlug, form.with, form.max);
  // A list without a max is a field still empty (missing); the other problems are filled but invalid.
  const missing = problem === "maxRequired" ? [t("fMax")] : [];
  const invalid = problem === "maxRequired" ? null : problem;
  // Partners of another center stay listed (the rule is global): never dropped just because this center lacks them.
  const all = [...new Set([...options, ...form.with])].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const q = query.trim().toLowerCase();
  const shown = all.filter((s) => !q || nameOf(s).toLowerCase().includes(q) || s.includes(q));
  const toggle = (s: string) => setForm((f) => ({ ...f, with: f.with.includes(s) ? f.with.filter((x) => x !== s) : [...f.with, s] }));

  const { submitting, submit } = useSubmit(() => putTogether(rule.serviceSlug, togetherBody(form.with, form.max), centerId), {
    successMessage: t("saved"),
    onSuccess: (saved) => {
      if (saved.partnersGivenDefaultMax.length > 0)
        toast.warning(t("partnersGivenDefaultMax", { therapies: saved.partnersGivenDefaultMax.map(nameOf).join(", ") }));
      onSaved();
    },
    onError: (err) => {
      if (!(err instanceof ApiError) || err.code !== "TOGETHER_INVALID") return false;
      const slugs = Array.isArray(err.data?.slugs) ? (err.data.slugs as string[]).join(", ") : "";
      const keys = problemKeys(err.data, "resources.together.problem");
      toast.error([tRoot("resources.together.invalid"), ...keys.map((k) => tRoot(k, { slugs }))].join(" "));
      return true;
    },
  });

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={t("dialogTitle", { therapy: nameOf(rule.serviceSlug) })}
      description={t("dialogHint")}
      onSubmit={() => submit()}
      submitting={submitting}
      missing={missing}
      blocked={invalid != null}
      reason={invalid ? tRoot(`resources.together.problem.${invalid}`) : null}
    >
      <Field label={t("fWith")}>
        <div className="space-y-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder={t("search")}
            aria-label={t("search")}
            className="h-9"
          />
          <div className="grid max-h-64 gap-1.5 overflow-y-auto rounded-md border bg-card p-3 sm:grid-cols-2">
            {shown.map((s) => (
              <label key={s} className="flex min-w-0 items-center gap-2 text-sm">
                <Checkbox checked={form.with.includes(s)} onCheckedChange={() => toggle(s)} />
                <span className="truncate" title={nameOf(s)}>{nameOf(s)}</span>
              </label>
            ))}
          </div>
          {form.with.length === 0 && <p className="text-xs text-muted-foreground">{t("noneTicked")}</p>}
        </div>
      </Field>
      <Field label={t("fMax")} htmlFor="together-max" hint={t("fMaxHint")} required={form.with.length > 0}>
        <Input id="together-max" value={form.max} onChange={(e) => setForm({ max: e.target.value })} inputMode="numeric" placeholder="—" className="w-24 tabular-nums" />
      </Field>
    </FormDialog>
  );
}
