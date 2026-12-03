"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { setSelfCheckInEnabled } from "@/lib/api/self-check-in";
import { getPanelConfiguracion } from "@/lib/api/configuracion-panel";
import { apiErrorMessage } from "@/lib/api/errors";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface Props {
  centerId: string;
  canEdit: boolean;
}

type Estado = { kind: "loading" } | { kind: "ok"; enabled: boolean } | { kind: "fail" };

// Whether the center's patient self check-in (QR → "Llegué") is on. Born false per center
// (cmr-be's SelfCheckInSettings), switched here and read from the same source
// `useSelfCheckInEnabled` uses (`configuracion/panel`'s `selfCheckInEnabled` item) — the BE's
// settings route is write-only, no dedicated read. Mount with key={centerId}.
export function SelfCheckInSettings({ centerId, canEdit }: Props) {
  const t = useTranslations("aparienciaCorporativa");
  const [estado, setEstado] = React.useState<Estado>({ kind: "loading" });
  const [guardando, setGuardando] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getPanelConfiguracion(centerId)
      .then((items) => {
        if (!active) return;
        const item = items.find((i) => i.clave === "selfCheckInEnabled");
        setEstado({ kind: "ok", enabled: item?.valor === true });
      })
      .catch(() => active && setEstado({ kind: "fail" }));
    return () => {
      active = false;
    };
  }, [centerId]);

  async function toggle(v: boolean) {
    if (estado.kind !== "ok") return;
    const previo = estado.enabled;
    setEstado({ kind: "ok", enabled: v });
    setGuardando(true);
    try {
      await setSelfCheckInEnabled(centerId, v);
      toast.success(t("selfCheckInSaved"));
    } catch (e) {
      setEstado({ kind: "ok", enabled: previo });
      toast.error(apiErrorMessage(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="mt-6 space-y-2 border-t pt-4">
      <h3 className="text-sm font-medium">{t("selfCheckInTitle")}</h3>
      <p className="text-xs text-muted-foreground">{t("selfCheckInHint")}</p>
      {estado.kind === "loading" && <p className="text-sm text-muted-foreground">{t("loading")}</p>}
      {estado.kind === "fail" && <p className="text-sm text-destructive">{t("selfCheckInLoadFail")}</p>}
      {estado.kind === "ok" && (
        <div className="flex items-center gap-3 rounded-md border p-3">
          <Switch
            id="ap-self-check-in"
            checked={estado.enabled}
            onCheckedChange={toggle}
            disabled={!canEdit || guardando}
          />
          <Label htmlFor="ap-self-check-in" className="flex-1 cursor-pointer">
            {t("selfCheckInLabel")}
          </Label>
        </div>
      )}
    </div>
  );
}
