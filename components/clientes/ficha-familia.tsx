"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";

import {
  addFamilyLink,
  listFamily,
  listRelationTypes,
  removeFamilyLink,
  type FamilyLink,
  type RelationType,
} from "@/lib/api/patient-duplicates";
import { listPacientes, type Paciente } from "@/lib/api/pacientes";
import { missingFields } from "@/lib/forms/missing";
import { matchName } from "@/lib/pacientes/duplicate-guard";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { EmptyState, ErrorState, Panel } from "@/components/kit/panel";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { useConfirm } from "@/components/kit/confirm-host";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// «Familia» on the patient record (cmr-be #857): who this patient is related to, said from this patient's
// side, across every center the person can read (a relative in a center they cannot read shows as «otro
// centro»). Adding and removing need patients.update; removing confirms, and a link can always be re-added.
export function FichaFamilia({ patientId, centerId }: { patientId: string; centerId?: string }) {
  const t = useTranslations("patients.family");
  const tRoot = useTranslations();
  const { can } = useCan();
  const canEdit = can("patients.update");
  const confirm = useConfirm();
  const res = useResource<FamilyLink[]>(() => listFamily(patientId, centerId), [patientId, centerId]);
  const [adding, setAdding] = React.useState(false);
  const label = (k: string) => (tRoot.has(k) ? tRoot(k) : k);
  const remove = useSubmit((linkId: string) => removeFamilyLink(patientId, linkId, centerId), {
    successMessage: t("removed"),
    onSuccess: () => res.refresh(),
  });

  return (
    <Panel
      title={t("title")}
      actions={canEdit && <Button variant="outline" size="sm" onClick={() => setAdding(true)}>{t("add")}</Button>}
    >
      {res.state.kind === "loading" ? (
        <div className="px-5 py-4"><div className="h-4 w-48 animate-pulse rounded bg-muted" /></div>
      ) : res.state.kind === "fail" ? (
        <div className="p-5"><ErrorState message={res.state.message} /></div>
      ) : res.state.data.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <ul className="divide-y">
          {res.state.data.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-5 py-3 text-sm">
              <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground">{label(l.relationLabelKey)}</span>
              {l.other ? (
                <Link href={`/patients/${l.other.id}`} className="font-medium hover:underline">{matchName(l.other)}</Link>
              ) : (
                <span className="text-muted-foreground">{t("otherCenter")}</span>
              )}
              {l.other?.medicalRecordNumber && <span className="text-xs text-muted-foreground tabular-nums">#{l.other.medicalRecordNumber}</span>}
              {canEdit && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="ml-auto size-8" aria-label={t("actions")} title={t("actions")}>
                      <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      className="text-destructive"
                      onSelect={async () => {
                        if (await confirm({ title: t("removeTitle"), description: t("removeBody"), confirmLabel: t("remove"), destructive: true })) await remove.submit(l.id);
                      }}
                    >
                      {t("remove")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </li>
          ))}
        </ul>
      )}
      <AddFamilyLinkDialog
        open={adding}
        onOpenChange={setAdding}
        patientId={patientId}
        centerId={centerId}
        onSaved={() => { setAdding(false); res.refresh(); }}
      />
    </Panel>
  );
}

/**
 * Links `patientId` to a relative. Without `candidates` it searches every readable center; with them (the
 * look-alikes a save just reported) it offers only those. `relationTypeId` is THIS patient's relation to
 * the other.
 */
export function AddFamilyLinkDialog({
  open,
  onOpenChange,
  patientId,
  centerId,
  candidates,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  patientId: string;
  centerId?: string;
  candidates?: { id: string; label: string }[];
  onSaved: () => void;
}) {
  const t = useTranslations("patients.family");
  const tRoot = useTranslations();
  const [form, setForm] = useDialogForm(() => ({ q: "", relativeId: candidates?.length === 1 ? candidates[0].id : "", relationTypeId: "" }), open);
  const types = useResource<RelationType[]>(() => (open ? listRelationTypes() : Promise.resolve([])), [open]);
  const term = form.q.trim();
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(term), 300);
    return () => clearTimeout(id);
  }, [term]);
  const search = useResource<Paciente[]>(
    () => (!candidates && debounced.length >= 2 ? listPacientes({ q: debounced, limit: 8 }, null).then((r) => r.items) : Promise.resolve([])),
    [debounced, !!candidates],
  );
  const options = candidates ?? (search.state.kind === "ok" ? search.state.data.filter((p) => p.id !== patientId).map((p) => ({
    id: p.id,
    label: [matchName(p), p.medicalRecordNumber ? `#${p.medicalRecordNumber}` : null, (p as { clinicName?: string | null }).clinicName].filter(Boolean).join(" · "),
  })) : []);
  const missing = missingFields([[t("relative"), !!form.relativeId], [t("relation"), !!form.relationTypeId]]);
  const { submitting, submit } = useSubmit(
    () => addFamilyLink(patientId, { relatedPatientId: form.relativeId, relationTypeId: form.relationTypeId }, centerId),
    { successMessage: t("added"), onSuccess: onSaved },
  );
  const label = (k: string) => (tRoot.has(k) ? tRoot(k) : k);

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} size="md" title={t("addTitle")} onSubmit={() => submit()} submitting={submitting} missing={missing}>
      {!candidates && (
        <Field label={t("search")} htmlFor="fam-q">
          <Input
            id="fam-q"
            value={form.q}
            onChange={(e) => setForm({ q: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder={t("searchPlaceholder")}
          />
        </Field>
      )}
      <Field label={t("relative")} required>
        <div role="radiogroup" aria-label={t("relative")} className="max-h-60 space-y-1.5 overflow-y-auto">
          {options.length === 0 ? (
            <p className="text-sm text-muted-foreground">{candidates ? "—" : term.length < 2 ? t("typeToSearch") : search.state.kind === "loading" ? tRoot("common.loading") : t("noResults")}</p>
          ) : (
            options.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                <input type="radio" name="fam-relative" checked={form.relativeId === o.id} onChange={() => setForm({ relativeId: o.id })} />
                <span>{o.label}</span>
              </label>
            ))
          )}
        </div>
      </Field>
      <Field label={t("relation")} hint={t("relationHint")} required>
        <Select value={form.relationTypeId} onValueChange={(v) => setForm({ relationTypeId: v })}>
          <SelectTrigger className="w-full"><SelectValue placeholder={t("relationPlaceholder")} /></SelectTrigger>
          <SelectContent>
            {(types.state.kind === "ok" ? types.state.data : []).filter((r) => r.active).map((r) => (
              <SelectItem key={r.id} value={r.id}>{label(r.labelKey)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </FormDialog>
  );
}
