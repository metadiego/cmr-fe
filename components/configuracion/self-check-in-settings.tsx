"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  setSelfCheckInEnabled,
  setSelfCheckInIdentifier,
  getSelfCheckInSettings,
  type SelfCheckInIdentifier,
} from "@/lib/api/self-check-in";
import { apiErrorMessage } from "@/lib/api/errors";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  centerId: string;
  canEdit: boolean;
}

type Estado = { kind: "loading" } | { kind: "ok"; enabled: boolean; identifier: SelfCheckInIdentifier } | { kind: "fail" };

// Whether the center's patient self check-in (QR → "Llegué") is on. Born false per center
// (cmr-be's SelfCheckInSettings), switched here and read from the same GET /self-check-in/settings
// `useSelfCheckInEnabled` uses (cmr-be #844) — one source for both, instead of this page reading the
// general config panel while the desk reads something else. Mount with key={centerId}.
export function SelfCheckInSettings({ centerId, canEdit }: Props) {
  const t = useTranslations("aparienciaCorporativa");
  const [estado, setEstado] = React.useState<Estado>({ kind: "loading" });
  const [guardando, setGuardando] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getSelfCheckInSettings(centerId)
      .then((rows) => {
        if (!active) return;
        const row = rows.find((r) => r.clinicId === centerId);
        setEstado({ kind: "ok", enabled: row?.selfCheckInEnabled === true, identifier: row?.selfCheckInIdentifier ?? "record" });
      })
      .catch(() => active && setEstado({ kind: "fail" }));
    return () => {
      active = false;
    };
  }, [centerId]);

  async function toggle(v: boolean) {
    if (estado.kind !== "ok") return;
    const previo = estado.enabled;
    setEstado({ ...estado, enabled: v });
    setGuardando(true);
    try {
      await setSelfCheckInEnabled(centerId, v);
      toast.success(t("selfCheckInSaved"));
    } catch (e) {
      setEstado({ ...estado, enabled: previo });
      toast.error(apiErrorMessage(e));
    } finally {
      setGuardando(false);
    }
  }

  async function changeIdentifier(v: SelfCheckInIdentifier) {
    if (estado.kind !== "ok") return;
    const previo = estado.identifier;
    setEstado({ ...estado, identifier: v });
    setGuardando(true);
    try {
      await setSelfCheckInIdentifier(centerId, v);
      toast.success(t("selfCheckInSaved"));
    } catch (e) {
      setEstado({ ...estado, identifier: previo });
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
        <div className="space-y-3">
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
          <div className="flex items-center gap-3 rounded-md border p-3">
            <Label htmlFor="ap-self-check-in-identifier" className="flex-1">
              {t("selfCheckInIdentifierLabel")}
            </Label>
            <Select
              value={estado.identifier}
              onValueChange={(v) => changeIdentifier(v as SelfCheckInIdentifier)}
              disabled={!canEdit || guardando}
            >
              <SelectTrigger id="ap-self-check-in-identifier" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="record">{t("selfCheckInIdentifierRecord")}</SelectItem>
                <SelectItem value="phone">{t("selfCheckInIdentifierPhone")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
}
