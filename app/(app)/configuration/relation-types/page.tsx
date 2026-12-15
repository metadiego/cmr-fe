"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";

import {
  createRelationType,
  listRelationTypes,
  updateRelationType,
  type RelationType,
} from "@/lib/api/patient-family";
import { relationText } from "@/lib/patients/family";
import {
  defaultLabelKey,
  inverseOptions,
  relationTypeMissing,
  relationTypeReason,
  relationTypeSortOrder,
} from "@/lib/patients/relation-type-form-missing";
import { useResource } from "@/hooks/use-resource";
import { ConfigGuard } from "@/components/configuracion/config-guard";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormSheet } from "@/components/kit/form-sheet";
import { Field } from "@/components/kit/field";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { RequiredLegend } from "@/components/kit/required-mark";
import { StatusBadge } from "@/components/kit/status-badge";
import { EmptyState, ErrorState, LoadingPanel, Panel, RecordTable, Td, Th } from "@/components/kit/panel";

// Catalogue of family relation types (BE: /patients/relation-types). Global, not per center. No hard
// delete: a relation already used by a link is retired (active:false), never removed.
export default function RelationTypesPage() {
  const t = useTranslations("patients.relationTypes");
  const { state, reload } = useResource<RelationType[]>(() => listRelationTypes(), []);
  const [editing, setEditing] = React.useState<RelationType | "new" | null>(null);

  return (
    <ConfigGuard permiso="patients.config">
      <PageContainer>
        <PageHeader
          title={t("title")}
          description={t("help")}
          actions={
            <Button size="sm" onClick={() => setEditing("new")}>
              <HugeiconsIcon icon={Add01Icon} className="size-4" />
              {t("new")}
            </Button>
          }
        />
        <p className="text-xs text-muted-foreground">{t("labelHelp")}</p>

        {state.kind === "loading" && <LoadingPanel />}
        {state.kind === "fail" && <ErrorState message={state.message || t("loadFailed")} />}
        {state.kind === "ok" && (
          <Panel>
            {state.data.length === 0 ? (
              <EmptyState>{t("empty")}</EmptyState>
            ) : (
              <RecordTable
                head={
                  <>
                    <Th>{t("colRelation")}</Th>
                    <Th>{t("colInverse")}</Th>
                    <Th right>{t("colOrder")}</Th>
                    <Th>{t("colActive")}</Th>
                    <Th><span className="sr-only">{t("actions")}</span></Th>
                  </>
                }
              >
                {state.data.map((r) => (
                  <RelationRow key={r.id} item={r} onEdit={() => setEditing(r)} onChanged={reload} />
                ))}
              </RecordTable>
            )}
          </Panel>
        )}

        {editing && state.kind === "ok" && (
          <RelationFormSheet
            item={editing === "new" ? null : editing}
            slugs={state.data.map((r) => r.slug)}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        )}
      </PageContainer>
    </ConfigGuard>
  );
}

function RelationRow({
  item,
  onEdit,
  onChanged,
}: {
  item: RelationType;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("patients.relationTypes");
  const tRoot = useTranslations();
  const { submitting, submit } = useSubmit(
    (active: boolean) => updateRelationType(item.id, { active }),
    { successMessage: t("updated"), onSuccess: onChanged },
  );
  const label = relationText(item.labelKey, tRoot.has, tRoot);

  return (
    <tr className={item.active ? undefined : "text-muted-foreground"}>
      <Td>
        <p className="font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">
          {item.slug} · {item.labelKey}
        </p>
      </Td>
      <Td>{item.inverseSlug}</Td>
      <Td className="text-right tabular-nums">{item.sortOrder}</Td>
      <Td>
        <div className="flex items-center gap-3">
          <Switch checked={item.active} disabled={submitting} onCheckedChange={(v) => submit(v)} aria-label={t("active")} />
          <StatusBadge kind="relationType" value={item.active ? "active" : "inactive"} />
        </div>
      </Td>
      <Td className="text-right">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label={t("actions")} title={t("actions")}>
              <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>{t("edit")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Td>
    </tr>
  );
}

function RelationFormSheet({
  item,
  slugs,
  onClose,
  onSaved,
}: {
  item: RelationType | null;
  slugs: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("patients.relationTypes");
  const isNew = !item;
  // labelKey null = untouched: it follows the slug (patients.relation.<slug>) until the person types.
  const [f, set] = useDialogForm(
    () => ({
      slug: "",
      labelKey: item ? item.labelKey : (null as string | null),
      inverseSlug: item?.inverseSlug ?? "",
      sortOrder: item ? String(item.sortOrder) : "",
    }),
    true,
    item?.id,
  );
  const labelKey = f.labelKey ?? defaultLabelKey(f.slug);

  const missing = relationTypeMissing({ isNew, slug: f.slug, labelKey, inverseSlug: f.inverseSlug, sortOrder: f.sortOrder }).map((k) => t(k));
  const reasonKey = relationTypeReason({ isNew, slug: f.slug, sortOrder: f.sortOrder });
  const reason = reasonKey === "slug" ? t("slugInvalid") : reasonKey === "sortOrder" ? t("sortOrderInvalid") : null;
  const slug = f.slug.trim();
  const options = inverseOptions(slugs, isNew ? slug : "");

  // A 400/409 from the BE shows its message (useSubmit's toast) and the sheet stays open.
  const { submitting, submit } = useSubmit(
    async () => {
      const sortOrder = relationTypeSortOrder(f.sortOrder);
      if (item) {
        await updateRelationType(item.id, { labelKey: labelKey.trim(), inverseSlug: f.inverseSlug, sortOrder });
      } else {
        await createRelationType({ slug, labelKey: labelKey.trim(), inverseSlug: f.inverseSlug, sortOrder });
      }
    },
    { successMessage: item ? t("updated") : t("created"), onSuccess: onSaved },
  );

  return (
    <FormSheet
      open
      onOpenChange={(v) => !v && onClose()}
      size="sm"
      title={item ? t("edit") : t("new")}
      missing={missing}
      reason={reason}
      submitting={submitting}
      extra={isNew ? <RequiredLegend className="text-xs text-muted-foreground sm:mr-auto" /> : undefined}
      onSubmit={() => submit()}
    >
      <Field label={t("slug")} htmlFor="rt-slug" hint={t("slugHint")} required={isNew}>
        <Input
          id="rt-slug"
          aria-describedby="rt-slug-hint"
          value={item ? item.slug : f.slug}
          disabled={!isNew}
          onChange={(e) => set({ slug: e.target.value })}
        />
      </Field>

      <Field label={t("labelKey")} htmlFor="rt-labelkey" hint={t("labelKeyHint")} required>
        <Input
          id="rt-labelkey"
          aria-describedby="rt-labelkey-hint"
          value={labelKey}
          onChange={(e) => set({ labelKey: e.target.value })}
        />
      </Field>

      <Field label={t("inverseSlug")} htmlFor="rt-inverse" hint={t("inverseHint")} required>
        <Select value={f.inverseSlug} onValueChange={(v) => set({ inverseSlug: v })}>
          <SelectTrigger id="rt-inverse" aria-describedby="rt-inverse-hint">
            <SelectValue placeholder={t("chooseInverse")} />
          </SelectTrigger>
          <SelectContent>
            {options.map((s) => (
              <SelectItem key={s} value={s}>
                {isNew && s === slug ? t("inverseSelf", { slug: s }) : s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label={t("sortOrder")} htmlFor="rt-order" hint={t("sortOrderHint")} required={!isNew}>
        <Input
          id="rt-order"
          aria-describedby="rt-order-hint"
          inputMode="numeric"
          className="tabular-nums"
          value={f.sortOrder}
          onChange={(e) => set({ sortOrder: e.target.value })}
        />
      </Field>
    </FormSheet>
  );
}
