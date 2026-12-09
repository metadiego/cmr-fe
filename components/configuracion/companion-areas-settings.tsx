"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { getServicios, updateServicio, type Servicio } from "@/lib/api/servicios";
import { apiErrorMessage } from "@/lib/api/errors";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface Props {
  centerId: string;
  canEdit: boolean;
}

type Estado = { kind: "loading" } | { kind: "ok"; servicios: Servicio[] } | { kind: "fail" };

// «Sumar áreas de terapias simultáneas» (cmr-be #830, owner 03-dic-2026, handoff
// areas-sumadas-laser): Láser lleva MLS (4 áreas) + HILT (3) a la vez — con esto ENCENDIDO la
// casilla «Áreas» de patient-desk y las estadísticas del técnico muestran la SUMA (7), apagado
// (default) solo el paquete ancla. Apagado y encendido por centro no tocan ocupación de sala, cola
// ni acciones — eso lo resuelve el BE. Solo se ofrece para servicios con terapias simultáneas
// (`packageConsumption === 'simultaneo'`, hoy Láser en ambos centros). Mismo patrón que
// SelfCheckInSettings: lectura/escritura propias, optimista con revertir si falla. Mount con
// key={centerId}.
export function CompanionAreasSettings({ centerId, canEdit }: Props) {
  const t = useTranslations("aparienciaCorporativa");
  const [estado, setEstado] = React.useState<Estado>({ kind: "loading" });
  const [guardando, setGuardando] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    getServicios(centerId)
      .then((lista) => {
        if (!active) return;
        // Gate on `packageConsumption === "simultaneo"`, NOT `primaryPackageRule` — that field is an
        // independent, already-live switch for session-numbering (cmr-be session-numbers-of-board.ts);
        // flipping it would silently change which package's delivery count numbers existing sessions.
        // Verified live: Láser has "simultaneo" in both Bayamón and Caguas (cmr-be-f2, 03-dic-2026).
        setEstado({ kind: "ok", servicios: lista.filter((s) => s.packageConsumption === "simultaneo") });
      })
      .catch(() => active && setEstado({ kind: "fail" }));
    return () => {
      active = false;
    };
  }, [centerId]);

  async function toggle(servicio: Servicio, v: boolean) {
    if (estado.kind !== "ok") return;
    const previo = servicio.companionAreas;
    setEstado({
      kind: "ok",
      servicios: estado.servicios.map((s) => (s.id === servicio.id ? { ...s, companionAreas: v ? "sum" : "primary" } : s)),
    });
    setGuardando(servicio.id);
    try {
      await updateServicio(servicio.id, { companionAreas: v ? "sum" : "primary" }, centerId);
      toast.success(t("companionAreasSaved"));
    } catch (e) {
      setEstado({
        kind: "ok",
        servicios: estado.servicios.map((s) => (s.id === servicio.id ? { ...s, companionAreas: previo } : s)),
      });
      toast.error(apiErrorMessage(e));
    } finally {
      setGuardando(null);
    }
  }

  if (estado.kind === "ok" && estado.servicios.length === 0) return null;

  return (
    <div className="mt-6 space-y-2 border-t pt-4">
      <h3 className="text-sm font-medium">{t("companionAreasTitle")}</h3>
      <p className="text-xs text-muted-foreground">{t("companionAreasHint")}</p>
      {estado.kind === "loading" && <p className="text-sm text-muted-foreground">{t("loading")}</p>}
      {estado.kind === "fail" && <p className="text-sm text-destructive">{t("companionAreasLoadFail")}</p>}
      {estado.kind === "ok" && (
        <div className="space-y-2">
          {estado.servicios.map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-md border p-3">
              <Switch
                id={`ca-${s.id}`}
                checked={s.companionAreas === "sum"}
                onCheckedChange={(v) => toggle(s, v)}
                disabled={!canEdit || guardando === s.id}
              />
              <Label htmlFor={`ca-${s.id}`} className="flex-1 cursor-pointer">
                {s.name}
              </Label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
