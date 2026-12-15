"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { updateCenter, type Centro } from "@/lib/api/centers";
import { CLAIM_CHANNELS, claimChannelsOf, toggleClaimChannel } from "@/lib/centers/claim-channels";
import { FormDialog } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { Checkbox } from "@/components/ui/checkbox";

// «Canales que reclaman» of one center (centers.update): which booking channels give a patient with no
// owner to the agent who books. Front desk is not offered (the BE refuses it). Empty = nobody claims
// here. Spec docs/specs/patient-portfolio-owner.md.
export function ClaimChannelsDialog({
  centro,
  open,
  onOpenChange,
  onSaved,
}: {
  centro: Centro | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("admin.claimChannels");
  const [f, set] = useDialogForm(() => ({ channels: claimChannelsOf(centro?.portfolioClaimChannels) }), open, centro?.id);
  const saving = useSubmit(
    () => updateCenter(centro!.id, { portfolioClaimChannels: f.channels }),
    {
      onSuccess: () => {
        toast.success(t("saved"));
        onOpenChange(false);
        onSaved();
      },
    },
  );

  return (
    <FormDialog
      open={open && !!centro}
      onOpenChange={onOpenChange}
      size="sm"
      title={t("title", { name: centro?.name ?? "" })}
      description={t("description")}
      onSubmit={() => saving.submit()}
      submitting={saving.submitting}
      reason={f.channels.length === 0 ? t("noneHint") : null}
    >
      <div className="space-y-3">
        {CLAIM_CHANNELS.map((c) => (
          <label key={c} htmlFor={`claim-${c}`} className="flex items-start gap-3 text-sm">
            <Checkbox
              id={`claim-${c}`}
              checked={f.channels.includes(c)}
              onCheckedChange={(v) => set({ channels: toggleClaimChannel(f.channels, c, v === true) })}
            />
            <span>
              <span className="block font-medium">{t(`channel.${c}`)}</span>
              <span className="block text-xs text-muted-foreground">{t(`hint.${c}`)}</span>
            </span>
          </label>
        ))}
        <p className="text-xs text-muted-foreground">{t("frontdeskNever")}</p>
      </div>
    </FormDialog>
  );
}
