"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { getCentroPreferences, updateCentroPreferences } from "@/lib/api/preferences";
import { toastError } from "@/lib/api/errors";
import { withInvoicePackagesSwitch } from "@/lib/frontdesk/legacy-session-number";
import type { ThemeConfig } from "@/lib/theme/config";
import { Switch } from "@/components/ui/switch";

type State = { kind: "loading" } | { kind: "ok"; layer: ThemeConfig } | { kind: "fail" };

// Whether a typed session number may correct a package born from an invoice of this system
// (session-number-invoice-packages-handoff.md). Center layer key
// `frontdesk.sessionNumberCorrectsInvoicePackages`, off when absent. The PUT sends the whole layer
// back, so the GET's layer is merged, never replaced. Mount with key={centerId}.
export function SessionNumberInvoiceSetting({ centerId, canEdit }: { centerId: string; canEdit: boolean }) {
  const t = useTranslations("frontdesk.sessionNumber.setting");
  const tRoot = useTranslations();
  const [state, setState] = React.useState<State>({ kind: "loading" });
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getCentroPreferences(centerId)
      .then((layer) => active && setState({ kind: "ok", layer: layer ?? {} }))
      .catch(() => active && setState({ kind: "fail" }));
    return () => {
      active = false;
    };
  }, [centerId]);

  async function toggle(on: boolean) {
    if (state.kind !== "ok") return;
    setSaving(true);
    try {
      // Re-read right before writing so a change saved elsewhere in the layer is not overwritten.
      const fresh = (await getCentroPreferences(centerId)) ?? {};
      const next = withInvoicePackagesSwitch(fresh, on);
      await updateCentroPreferences(centerId, next);
      setState({ kind: "ok", layer: next });
      toast.success(t("saved"));
    } catch (e) {
      toastError(e, tRoot);
    } finally {
      setSaving(false);
    }
  }

  const on = state.kind === "ok" && state.layer.frontdesk?.sessionNumberCorrectsInvoicePackages === true;

  return (
    <div className="mt-6 space-y-2 border-t pt-4">
      <h3 className="text-sm font-medium">{t("title")}</h3>
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      {state.kind === "loading" && <div className="h-12 animate-pulse rounded-md bg-muted" />}
      {state.kind === "fail" && <p className="text-sm text-destructive">{t("loadFail")}</p>}
      {state.kind === "ok" && (
        <div className="flex items-center gap-3 rounded-md border p-3">
          <Switch id="session-number-invoice-packages" checked={on} disabled={!canEdit || saving} onCheckedChange={toggle} />
          <label htmlFor="session-number-invoice-packages" className="text-sm">
            {t("label")}
          </label>
        </div>
      )}
    </div>
  );
}
