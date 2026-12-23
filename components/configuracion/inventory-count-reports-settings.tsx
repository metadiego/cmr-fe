"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getCountReportSettings,
  putCountReportSettings,
  type CountReportAlias,
  type CountReportSettings,
} from "@/lib/api/inventory-count-reports";
import {
  buildSettingsPatch,
  hasSettingsChanges,
  settingsDiff,
  subjectPrefixCheck,
  type SettingsDiffEntry,
} from "@/lib/inventario/count-reports-settings";
import { missingFields } from "@/lib/forms/missing";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { useConfirm } from "@/components/kit/confirm-host";
import { ChipsInput } from "@/components/kit/chips-input";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { ErrorState, LoadingPanel, Panel } from "@/components/kit/panel";
import { ProductoPicker } from "@/components/inventario/producto-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";

// Per center: who may send a nightly vial-count report and how the BE should read it (cmr-be #962,
// handoff-inventory-count-reports.md). Same shell as InventoryBackdateSettings/DeskToolbarSettings:
// one Panel, read with inventory.read, written only with inventory.count_report.settings.
export function InventoryCountReportsSettings({ centerId, canEdit }: { centerId: string; canEdit: boolean }) {
  const t = useTranslations("inventoryCountReportsSettings");
  const res = useResource<CountReportSettings[]>(() => getCountReportSettings(centerId), [centerId]);
  if (res.state.kind === "loading") return <LoadingPanel rows={4} />;
  if (res.state.kind === "fail") return <ErrorState message={res.state.message} />;
  const row = res.state.data.find((r) => r.clinicId === centerId) ?? res.state.data[0];
  if (!row) return <ErrorState message={t("none")} />;
  return (
    <SettingsForm
      key={`${row.clinicId}|${JSON.stringify(row)}`}
      row={row}
      canEdit={canEdit}
      centerId={centerId}
      onSaved={res.reload}
    />
  );
}

function SettingsForm({
  row,
  canEdit,
  centerId,
  onSaved,
}: {
  row: CountReportSettings;
  canEdit: boolean;
  centerId: string;
  onSaved: () => void;
}) {
  const t = useTranslations("inventoryCountReportsSettings");
  const confirm = useConfirm();

  const [subjectPrefix, setSubjectPrefix] = React.useState(row.subjectPrefix);
  const [whatsappChatIds, setWhatsappChatIds] = React.useState(row.whatsappChatIds);
  const [allowedSenders, setAllowedSenders] = React.useState(row.allowedSenders);
  const [notifyManagers, setNotifyManagers] = React.useState(row.notifyManagers);
  const [managerRecipients, setManagerRecipients] = React.useState(row.managerRecipients);
  const [aliases, setAliases] = React.useState(row.aliases);

  const prefixCheck = subjectPrefixCheck(subjectPrefix);
  const edited: CountReportSettings = {
    ...row,
    subjectPrefix: prefixCheck.value,
    whatsappChatIds,
    allowedSenders,
    notifyManagers,
    managerRecipients,
    aliases,
  };
  const patch = buildSettingsPatch(row, edited);
  const dirty = hasSettingsChanges(patch);

  const saving = useSubmit(
    async () => {
      const diff = settingsDiff(row, patch);
      const description = diff
        .map((d) => `${t(`field.${d.field}`)}: ${diffValueText(d, t)}`)
        .join("\n");
      const ok = await confirm({ title: t("confirmTitle"), description, confirmLabel: t("confirmSave") });
      if (!ok) throw new Error("cancelled");
      return putCountReportSettings(centerId, patch);
    },
    {
      onSuccess: () => {
        toast.success(t("saved"));
        onSaved();
      },
      onError: (e) => {
        if (e instanceof Error && e.message === "cancelled") return true; // the person backed out of the confirm step; not a real error
        return false;
      },
    },
  );

  const missing = missingFields([[t("subjectPrefix"), !prefixCheck.invalid]]);
  const reason = prefixCheck.invalid ? t("subjectPrefixInvalid") : !dirty ? t("noChanges") : null;

  return (
    <Panel title={row.clinicName ?? t("title")} description={t("help")}>
      <div className="space-y-5 px-5 py-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("subjectPrefix")}
            htmlFor="cr-subject-prefix"
            hint={t("subjectPrefixHint")}
            error={prefixCheck.invalid ? t("subjectPrefixInvalid") : undefined}
          >
            <Input
              id="cr-subject-prefix"
              value={subjectPrefix}
              disabled={!canEdit}
              onChange={(e) => setSubjectPrefix(e.target.value)}
              className="w-40"
            />
          </Field>
          <Field label={t("notifyManagers")} htmlFor="cr-notify-managers" hint={t("notifyManagersHint")}>
            <Switch id="cr-notify-managers" checked={notifyManagers} disabled={!canEdit} onCheckedChange={setNotifyManagers} />
          </Field>
        </div>

        <Field label={t("whatsappChatIds")} htmlFor="cr-whatsapp" hint={t("whatsappChatIdsHint")}>
          <ChipsInput id="cr-whatsapp" values={whatsappChatIds} onChange={setWhatsappChatIds} disabled={!canEdit} placeholder={t("whatsappChatIdsPlaceholder")} />
        </Field>

        <Field label={t("allowedSenders")} htmlFor="cr-senders" hint={t("allowedSendersHint")}>
          <ChipsInput id="cr-senders" values={allowedSenders} onChange={setAllowedSenders} disabled={!canEdit} placeholder={t("allowedSendersPlaceholder")} />
        </Field>

        <Field label={t("managerRecipients")} htmlFor="cr-managers" hint={t("managerRecipientsHint")}>
          <ChipsInput id="cr-managers" values={managerRecipients} onChange={setManagerRecipients} disabled={!canEdit} placeholder={t("managerRecipientsPlaceholder")} />
        </Field>

        <AliasesEditor aliases={aliases} onChange={setAliases} canEdit={canEdit} />
      </div>
      {canEdit ? (
        <div className="border-t px-5 py-3">
          <FormFooter
            primary={{ label: t("save"), onClick: () => saving.submit() }}
            missing={missing}
            reason={reason}
            blocked={!!reason}
            submitting={saving.submitting}
          />
        </div>
      ) : (
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t("readOnly")}</p>
      )}
    </Panel>
  );
}

function diffValueText(d: SettingsDiffEntry, t: ReturnType<typeof useTranslations>): string {
  if (d.field === "aliases") {
    const text = (a: CountReportAlias[]) =>
      a.length ? a.map((x) => `${x.mention}→${x.productId ?? t("noDeducts")}`).join(", ") : t("empty");
    return `${text(d.previous)} → ${text(d.current)}`;
  }
  const one = (v: string | boolean | string[]) => {
    if (typeof v === "boolean") return v ? t("yes") : t("no");
    if (Array.isArray(v)) return v.length ? v.join(", ") : t("empty");
    return v || t("empty");
  };
  return `${one(d.previous)} → ${one(d.current)}`;
}

// "Cómo lo llama el personal" → producto, o «no descuenta» (cmr-be replaces the WHOLE list on save,
// never merges — editing here is always the full, final table for this center).
function AliasesEditor({
  aliases,
  onChange,
  canEdit,
}: {
  aliases: CountReportAlias[];
  onChange: (next: CountReportAlias[]) => void;
  canEdit: boolean;
}) {
  const t = useTranslations("inventoryCountReportsSettings");
  const [newMention, setNewMention] = React.useState("");

  function update(i: number, patch: Partial<CountReportAlias>) {
    onChange(aliases.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  }
  function remove(i: number) {
    onChange(aliases.filter((_, idx) => idx !== i));
  }
  function add() {
    const mention = newMention.trim();
    if (!mention) return;
    setNewMention("");
    onChange([...aliases, { mention, productId: null }]);
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{t("aliases")}</p>
      <div className="space-y-2 rounded-md border p-3">
        {aliases.map((a, i) => (
          <div key={`${a.mention}-${i}`} className="flex flex-wrap items-center gap-2">
            <span className="min-w-28 text-sm">{a.mention}</span>
            {a.productId === null ? (
              <span className="text-xs text-muted-foreground">{t("noDeducts")}</span>
            ) : (
              <ProductoPicker
                value={a.productId}
                onChange={(id) => update(i, { productId: id || null })}
                placeholder={t("pickProduct")}
                className="min-w-56 flex-1"
              />
            )}
            {canEdit && (
              <>
                <div className="flex items-center gap-1.5">
                  <Switch
                    id={`cr-alias-no-deducts-${i}`}
                    checked={a.productId === null}
                    onCheckedChange={(v) => update(i, { productId: v ? null : "" })}
                  />
                  <Label htmlFor={`cr-alias-no-deducts-${i}`} className="text-xs font-normal text-muted-foreground">
                    {t("noDeducts")}
                  </Label>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)} aria-label={t("removeAlias")}>
                  <HugeiconsIcon icon={Cancel01Icon} className="size-4" />
                </Button>
              </>
            )}
          </div>
        ))}
        {aliases.length === 0 && <p className="text-xs text-muted-foreground">{t("noAliases")}</p>}
        {canEdit && (
          <div className="flex items-center gap-2 border-t pt-2">
            <Input
              value={newMention}
              onChange={(e) => setNewMention(e.target.value)}
              placeholder={t("newAliasPlaceholder")}
              className="h-9 max-w-64"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Button type="button" variant="outline" size="sm" onClick={add}>
              <HugeiconsIcon icon={Add01Icon} className="size-4" />
              {t("addAlias")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
