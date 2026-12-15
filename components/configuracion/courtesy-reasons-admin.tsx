"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import {
  listCourtesyReasons,
  createCourtesyReason,
  updateCourtesyReason,
  type CourtesyReason,
} from "@/lib/api/courtesies";
import { toastError } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { missingFields } from "@/lib/forms/missing";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { Panel, RecordTable, Th, Td, EmptyState, LoadingPanel, ErrorState } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageContainer, PageHeader } from "@/components/ui/page";

// Configuración → Motivos de cortesía (cmr-be #868, handoff motivo-de-cortesia): the catalog an
// invoice's «Motivo de cortesía» selector reads from. Global, like formas de pago — no per-center
// rows. Adding one is a row, never code; `clave` is immutable once created (it is the stable key the
// API also accepts in place of the id).
export function CourtesyReasonsAdmin() {
  const t = useTranslations("courtesyReasons");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const { can } = useCan();
  const puedeConfig = can("courtesy_reasons.config");

  const { state, reload } = useResource<CourtesyReason[]>(() => listCourtesyReasons(true), []);
  const rows = state.kind === "ok" ? [...state.data].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)) : [];

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CourtesyReason | null>(null);

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        description={t("help")}
        actions={
          puedeConfig && (
            <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}>
              <HugeiconsIcon icon={Add01Icon} className="size-4" />
              {t("new")}
            </Button>
          )
        }
      />

      <Panel title={t("panelTitle")}>
        {state.kind === "loading" && <LoadingPanel rows={3} />}
        {state.kind === "fail" && <ErrorState message={state.message} />}
        {state.kind === "ok" && rows.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
        {state.kind === "ok" && rows.length > 0 && (
          <RecordTable
            head={
              <>
                <Th>{t("col.name")}</Th>
                <Th>{t("col.slug")}</Th>
                <Th right>{t("col.order")}</Th>
                <Th right>{t("col.active")}</Th>
                <Th />
              </>
            }
          >
            {rows.map((r) => (
              <tr key={r.id} className={r.active ? undefined : "text-muted-foreground"}>
                <Td className="font-medium">{r.name}</Td>
                <Td className="font-mono text-xs">{r.slug}</Td>
                <Td className="text-right tabular-nums">{r.sortOrder}</Td>
                <Td className="text-right">
                  <Switch
                    checked={r.active}
                    disabled={!puedeConfig}
                    onCheckedChange={(v) =>
                      updateCourtesyReason(r.id, { activo: v })
                        .then(() => reload())
                        .catch((e) => toastError(e, tRoot))
                    }
                    aria-label={t("col.active")}
                  />
                </Td>
                <Td className="text-right">
                  {puedeConfig && (
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(r); setOpen(true); }}>
                      <HugeiconsIcon icon={PencilEdit02Icon} className="size-4" />
                      {tc("edit")}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>

      <CourtesyReasonDialog open={open} reason={editing} onOpenChange={setOpen} onSaved={reload} />
    </PageContainer>
  );
}

type FormState = { clave: string; nombre: string; orden: string; activo: boolean };
const EMPTY: FormState = { clave: "", nombre: "", orden: "0", activo: true };

function toForm(r: CourtesyReason | null): FormState {
  if (!r) return EMPTY;
  return { clave: r.slug, nombre: r.name, orden: String(r.sortOrder ?? 0), activo: r.active };
}

function CourtesyReasonDialog({
  open,
  reason,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  reason: CourtesyReason | null;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("courtesyReasons");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const isEdit = !!reason;
  const [form, update] = useDialogForm<FormState>(() => toForm(reason), open, reason?.id);
  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    update({ [k]: v } as Partial<FormState>);
  }

  const missing = missingFields([
    [t("field.name"), form.nombre.trim().length > 0],
    [t("field.slug"), isEdit || form.clave.trim().length > 0],
  ]);

  const { submitting, submit } = useSubmit(
    async () => {
      if (isEdit && reason) {
        await updateCourtesyReason(reason.id, {
          nombre: form.nombre.trim(),
          orden: Number(form.orden) || 0,
          activo: form.activo,
        });
        toast.success(t("updated"));
      } else {
        await createCourtesyReason({
          clave: form.clave.trim(),
          nombre: form.nombre.trim(),
          orden: Number(form.orden) || 0,
          activo: form.activo,
        });
        toast.success(t("created"));
      }
    },
    {
      onSuccess: () => {
        onOpenChange(false);
        onSaved();
      },
      onError: (err) => {
        toastError(err, tRoot);
        return true;
      },
    },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={isEdit ? t("editTitle") : t("newTitle")}
      onSubmit={submit}
      submitLabel={tc("save")}
      submitting={submitting}
      missing={missing}
    >
      <Field label={t("field.name")} htmlFor="courtesy-reason-name" required>
        <Input id="courtesy-reason-name" value={form.nombre} onChange={(e) => set("nombre", e.target.value)} />
      </Field>
      <Field label={t("field.slug")} htmlFor="courtesy-reason-slug" required={!isEdit} hint={isEdit ? t("field.slugLocked") : undefined}>
        <Input
          id="courtesy-reason-slug"
          value={form.clave}
          onChange={(e) => set("clave", e.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, "_"))}
          disabled={isEdit}
          className="font-mono"
        />
      </Field>
      <Field label={t("field.order")} htmlFor="courtesy-reason-order">
        <Input id="courtesy-reason-order" inputMode="numeric" value={form.orden} onChange={(e) => set("orden", e.target.value.replace(/[^\d]/g, ""))} />
      </Field>
      <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2 shadow-xs">
        <span className="text-sm">{t("field.active")}</span>
        <Switch checked={form.activo} onCheckedChange={(v) => set("activo", v)} />
      </div>
    </FormDialog>
  );
}
