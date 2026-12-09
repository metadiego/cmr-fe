"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";

import {
  createRelationType,
  listRelationTypes,
  updateRelationType,
  type RelationType,
} from "@/lib/api/patient-duplicates";
import { missingFields } from "@/lib/forms/missing";
import {
  normalizeRelationSlug,
  relationTypeBody,
  relationTypeProblems,
  type RelationTypeDraft,
} from "@/lib/pacientes/relation-type-form";
import { useResource } from "@/hooks/use-resource";
import { EmptyState, ErrorState, LoadingPanel, Panel, RecordTable, Td, Th } from "@/components/kit/panel";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { useConfirm } from "@/components/kit/confirm-host";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// The family-relation catalog (cmr-be #857): the relations «Familia» and the duplicate guard offer. It is
// global (not per center). There is no hard delete: a relation is retired (`active: false`) and can be
// brought back. Gated by the page on patients.config; the BE is the authority.
export function RelationTypesSection() {
  const t = useTranslations("patients.relationTypes");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const { state, reload } = useResource(() => listRelationTypes(), []);
  const [editing, setEditing] = React.useState<RelationType | "new" | null>(null);
  const label = (k: string) => (tRoot.has(k) ? tRoot(k) : k);
  const rows = state.kind === "ok" ? state.data : [];
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  const toggle = useSubmit(
    async (r: RelationType) => {
      if (r.active && !(await confirm({ title: t("retireTitle"), destructive: true, description: t("retireBody", { name: label(r.labelKey) }) }))) return null;
      return updateRelationType(r.id, { active: !r.active });
    },
    { onSuccess: (v) => v && reload() },
  );

  return (
    <Panel
      title={t("title")}
      description={t("help")}
      actions={<Button size="sm" variant="outline" onClick={() => setEditing("new")}>{t("add")}</Button>}
    >
      {state.kind === "loading" ? (
        <LoadingPanel rows={4} />
      ) : state.kind === "fail" ? (
        <ErrorState message={state.message} />
      ) : rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("name")}</Th>
              <Th>{t("slug")}</Th>
              <Th>{t("inverse")}</Th>
              <Th right>{t("order")}</Th>
              <Th>{t("status")}</Th>
              <Th><span className="sr-only">{t("actions")}</span></Th>
            </>
          }
        >
            {rows.map((r) => (
              <tr key={r.id} className={r.active ? undefined : "text-muted-foreground"}>
                <Td>{label(r.labelKey)}</Td>
                <Td className="font-mono text-xs">{r.slug}</Td>
                <Td>{bySlug.has(r.inverseSlug) ? label(bySlug.get(r.inverseSlug)!.labelKey) : <span className="font-mono text-xs">{r.inverseSlug}</span>}</Td>
                <Td className="text-right tabular-nums">{r.sortOrder ?? "—"}</Td>
                <Td>{r.active ? <Badge variant="outline">{t("active")}</Badge> : <Badge variant="secondary">{t("retired")}</Badge>}</Td>
                <Td className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={t("actions")} title={t("actions")}>
                        <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(r)}>{t("edit")}</DropdownMenuItem>
                      <DropdownMenuItem disabled={toggle.submitting} onSelect={() => toggle.submit(r)}>
                        {r.active ? t("retire") : t("restore")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </Td>
              </tr>
            ))}
        </RecordTable>
      )}
      <RelationTypeDialog
        record={editing === "new" ? null : editing}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        existing={rows}
        onSaved={() => {
          setEditing(null);
          reload();
        }}
      />
    </Panel>
  );
}

function RelationTypeDialog({
  record,
  open,
  onOpenChange,
  existing,
  onSaved,
}: {
  record: RelationType | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existing: RelationType[];
  onSaved: () => void;
}) {
  const t = useTranslations("patients.relationTypes");
  const isEdit = !!record;
  const [form, setForm] = useDialogForm<RelationTypeDraft>(
    () => ({
      slug: record?.slug ?? "",
      labelKey: record?.labelKey ?? "",
      inverseSlug: record?.inverseSlug ?? "",
      sortOrder: record?.sortOrder != null ? String(record.sortOrder) : "",
    }),
    open,
    record?.id,
  );
  const problems = relationTypeProblems(form, existing.map((r) => r.slug), isEdit);
  const reason = problems.duplicateSlug ? t("duplicateSlug") : problems.badOrder ? t("badOrder") : null;
  const missing = missingFields([
    [t("slug"), normalizeRelationSlug(form.slug) !== ""],
    [t("name"), form.labelKey.trim() !== ""],
    [t("inverse"), normalizeRelationSlug(form.inverseSlug) !== ""],
  ]);
  const { submitting, submit } = useSubmit(
    () => {
      if (reason) throw new Error(reason);
      const body = relationTypeBody(form, isEdit);
      return record ? updateRelationType(record.id, body) : createRelationType(body as Parameters<typeof createRelationType>[0]);
    },
    { successMessage: t("saved"), onSuccess: onSaved },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEdit ? t("editTitle") : t("addTitle")}
      onSubmit={() => submit()}
      submitting={submitting}
      missing={missing}
      reason={reason}
    >
      <Field label={t("slug")} hint={isEdit ? t("slugLocked") : t("slugHint")} htmlFor="rt-slug" required>
        <Input id="rt-slug" value={form.slug} disabled={isEdit} onChange={(e) => setForm({ slug: e.target.value })} placeholder="cousin" />
      </Field>
      <Field label={t("name")} hint={t("nameHint")} htmlFor="rt-label" required>
        <Input id="rt-label" value={form.labelKey} onChange={(e) => setForm({ labelKey: e.target.value })} />
      </Field>
      <Field label={t("inverse")} hint={t("inverseHint")} htmlFor="rt-inverse" required>
        <Input id="rt-inverse" list="rt-slugs" value={form.inverseSlug} onChange={(e) => setForm({ inverseSlug: e.target.value })} />
        <datalist id="rt-slugs">
          {existing.map((r) => <option key={r.id} value={r.slug} />)}
        </datalist>
      </Field>
      <Field label={t("order")} hint={t("orderHint")} htmlFor="rt-order">
        <Input id="rt-order" inputMode="numeric" className="tabular-nums" value={form.sortOrder} onChange={(e) => setForm({ sortOrder: e.target.value })} />
      </Field>
    </FormDialog>
  );
}
