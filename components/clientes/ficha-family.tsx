"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";

import { listFamily, listRelationTypes, removeFamilyLink, type FamilyLink } from "@/lib/api/patient-family";
import { activeRelations } from "@/lib/patients/duplicate-guard";
import { familyRow, relationText } from "@/lib/patients/family";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { EmptyState, ErrorState, Panel } from "@/components/kit/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FichaFamilyAddDialog } from "@/components/clientes/ficha-family-add-dialog";

// «Familia» on the patient record: the patient's family links, from THIS patient's side (the BE already
// picked the inverse label). Add and remove only with patients.update. Spec
// docs/specs/patient-duplicate-guard-handoff-fe.md. Read over every center the person can read, like the
// record itself: a relative in another center they can read shows by name, not masked.
export function FichaFamily({ patientId }: { patientId: string }) {
  const t = useTranslations("patients.family");
  const tRoot = useTranslations();
  const { can } = useCan();
  const canEdit = can("patients.update");
  const res = useResource(
    () => listFamily(patientId),
    [patientId],
  );
  const [open, setOpen] = React.useState(false);
  // The relation catalogue only matters to the add dialog: read it when it opens.
  const relRes = useResource(() => (canEdit && open ? listRelationTypes() : Promise.resolve([])), [canEdit, open]);
  const confirm = useConfirm();
  const removing = useSubmit((linkId: string) => removeFamilyLink(patientId, linkId), {
    successMessage: t("removed"),
    onSuccess: res.reload,
  });

  const rows = res.state.kind === "ok" ? res.state.data : null;

  async function remove(link: FamilyLink) {
    const name = familyRow(link).name ?? t("otherCenter");
    const ok = await confirm({
      title: t("removeTitle"),
      description: t("removeBody", { name }),
      confirmLabel: t("remove"),
      cancelLabel: tRoot("common.cancel"),
    });
    if (ok) await removing.submit(link.id);
  }

  return (
    <Panel
      title={t("title")}
      actions={
        canEdit ? (
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            {t("add")}
          </Button>
        ) : undefined
      }
    >
      {res.state.kind === "loading" && (
        <div className="space-y-3 px-5 py-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-40" />
        </div>
      )}
      {res.state.kind === "fail" && (
        <div className="px-5 py-4">
          <ErrorState message={t("loadFailed")} />
        </div>
      )}
      {rows && rows.length === 0 && (
        <EmptyState>
          {t("empty")}
          <span className="mt-1 block text-xs">{t("emptyHelp")}</span>
        </EmptyState>
      )}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-border/70">
          {rows.map((link) => {
            const row = familyRow(link);
            return (
              <li key={link.id} className="flex items-center gap-2 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <span className="font-medium">
                    {relationText(link.relationLabelKey, tRoot.has, tRoot)}
                  </span>
                  <span className="text-muted-foreground"> · </span>
                  {row.href ? (
                    <Link href={row.href} className="underline-offset-4 hover:underline">
                      {row.name ?? t("noName")}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{t("otherCenter")}</span>
                  )}
                  {row.record && (
                    <span className="text-xs text-muted-foreground tabular-nums"> · {t("record", { record: row.record })}</span>
                  )}
                </div>
                {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("rowActions")}
                        title={t("rowActions")}
                        disabled={removing.submitting}
                      >
                        <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => void remove(link)}>{t("remove")}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && (
        <FichaFamilyAddDialog
          open={open}
          onOpenChange={setOpen}
          patientId={patientId}
          relations={relRes.state.kind === "ok" ? activeRelations(relRes.state.data) : []}
          relationsFailed={relRes.state.kind === "fail"}
          onDone={res.reload}
        />
      )}
    </Panel>
  );
}
