"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getPatientDeskToolbar,
  setPatientDeskToolbar,
  type PatientDeskToolbarItem,
} from "@/lib/api/patient-desk-toolbar";
import { apiErrorLabel } from "@/lib/api/errors";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface Props {
  centerId: string;
  canEdit: boolean;
}

type Estado = { kind: "loading" } | { kind: "ok"; items: PatientDeskToolbarItem[] } | { kind: "fail" };

// Every optional element of the patient-desk toolbar/header, switched per center AS DATA (cmr-be
// #943, handoff-desk-toolbar-visibility.md) — the owner rejected a one-off switch for just the
// "sin factura" chip; every element gets the same on/off, painted from the GET's own `items`, never
// a hardcoded list here. Mount with key={centerId}, same as SelfCheckInSettings.
export function DeskToolbarSettings({ centerId, canEdit }: Props) {
  const t = useTranslations("aparienciaCorporativa");
  const tRoot = useTranslations();
  const [estado, setEstado] = React.useState<Estado>({ kind: "loading" });
  const [savingKey, setSavingKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    getPatientDeskToolbar(centerId)
      .then((rows) => {
        if (!active) return;
        setEstado({ kind: "ok", items: rows.find((r) => r.clinicId === centerId)?.items ?? [] });
      })
      .catch(() => active && setEstado({ kind: "fail" }));
    return () => {
      active = false;
    };
  }, [centerId]);

  async function toggle(key: string, visible: boolean) {
    if (estado.kind !== "ok") return;
    const previous = estado.items;
    setEstado({ kind: "ok", items: previous.map((i) => (i.key === key ? { ...i, visible } : i)) });
    setSavingKey(key);
    try {
      await setPatientDeskToolbar(centerId, [{ key, visible }]);
      toast.success(t("deskToolbarSaved"));
    } catch (e) {
      setEstado({ kind: "ok", items: previous });
      toast.error(apiErrorLabel(e, tRoot));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="mt-6 space-y-2 border-t pt-4">
      <h3 className="text-sm font-medium">{t("deskToolbarTitle")}</h3>
      <p className="text-xs text-muted-foreground">{t("deskToolbarHint")}</p>
      {estado.kind === "loading" && <p className="text-sm text-muted-foreground">{t("loading")}</p>}
      {estado.kind === "fail" && <p className="text-sm text-destructive">{t("deskToolbarLoadFail")}</p>}
      {estado.kind === "ok" && (
        <div className="space-y-2">
          {estado.items.map((item) => (
            <div key={item.key} className="flex items-center gap-3 rounded-md border p-3">
              <Switch
                id={`ap-desk-toolbar-${centerId}-${item.key}`}
                checked={item.visible}
                disabled={!canEdit || !!item.managedBy || savingKey === item.key}
                onCheckedChange={(v) => toggle(item.key, v)}
              />
              <Label htmlFor={`ap-desk-toolbar-${centerId}-${item.key}`} className="flex-1 cursor-pointer">
                {tRoot.has(item.labelKey) ? tRoot(item.labelKey) : item.key}
                {item.managedBy && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {t("deskToolbarManagedElsewhere")}
                  </span>
                )}
              </Label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
