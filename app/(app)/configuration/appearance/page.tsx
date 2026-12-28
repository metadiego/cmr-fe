"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getSystemPreferences,
  updateSystemPreferences,
} from "@/lib/api/preferences";
import type { ThemeConfig } from "@/lib/theme/config";
import { mezclarSoloTema } from "@/lib/theme/mezclar-capa";
import { AparienciaCentroCard } from "@/components/configuracion/apariencia-centro-card";
import { useCan } from "@/hooks/use-can";
import { useConfigCenters } from "@/hooks/use-config-centers";
import { apiErrorMessage } from "@/lib/api/errors";
import { ThemeEditor } from "@/components/theme/theme-editor";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";

// The look of the WHOLE app (colors, background, logo): one, set here by an admin, for every center and
// person. Below it, the business settings of each center, which have nothing to do with the look.
//
// The `config` of the layer is a free envelope that also carries business settings, so only the look
// keys are edited: read, merge, write. See docs/specs/app-wide-look.md

/** The layer while it is read from the BE. */
type Estado<T> =
  | { kind: "loading" }
  | { kind: "ok"; value: T }
  | { kind: "fail"; message: string };

export default function AparienciaCorporativaPage() {
  const t = useTranslations("aparienciaCorporativa");
  const { can } = useCan();
  const puedeSistema = can("preferences.update") || can("*");
  // --- capa SISTEMA ---
  const [sistema, setSistema] = React.useState<Estado<ThemeConfig>>({ kind: "loading" });
  const originalSistema = React.useRef<ThemeConfig | null>(null);
  const [guardandoSistema, setGuardandoSistema] = React.useState(false);

  // --- capa CENTRO: sigue al selector del encabezado (Bayamón | Caguas | Ambos), nunca un
  // selector propio — un admin que ve Caguas arriba pero edita Bayamón aquí fue el bug que
  // cerró esto (handoff apariencia-sigue-al-centro-activo, 03-dic-2026). Un ConfigCenter por
  // columna; con "Ambos" en el encabezado, useConfigCenters() devuelve más de uno.
  const configCenters = useConfigCenters();

  React.useEffect(() => {
    getSystemPreferences()
      .then((c) => {
        originalSistema.current = c;
        setSistema({ kind: "ok", value: c });
      })
      .catch((e) => setSistema({ kind: "fail", message: apiErrorMessage(e) }));
  }, []);

  async function guardarSistema() {
    if (sistema.kind !== "ok") return;
    setGuardandoSistema(true);
    try {
      await updateSystemPreferences(
        mezclarSoloTema(originalSistema.current, sistema.value),
      );
      toast.success(t("savedSystem"));
    } catch (e) {
      toast.error(apiErrorMessage(e));
    } finally {
      setGuardandoSistema(false);
    }
  }

  if (!puedeSistema) {
    return (
      <PageContainer>
        <p className="text-sm text-muted-foreground">{t("noAccess")}</p>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("description")} />

      {/* Sistema ocupa su propia fila completa; «Por centro» va debajo, con sus centros bien
          distribuidos (una o dos columnas según cuántos haya activos). Owner, 04-dic-2026. */}
      <div className="space-y-6">
        {puedeSistema && (
          <section className="rounded-md ring-1 ring-foreground/10 bg-card p-6 shadow-sm shadow-[rgba(16,32,64,0.06)] backdrop-blur">
            <h2 className="text-sm font-medium">{t("systemTitle")}</h2>
            <p className="mb-4 text-xs text-muted-foreground">{t("systemHint")}</p>
            {sistema.kind === "loading" && (
              <p className="text-sm text-muted-foreground">{t("loading")}</p>
            )}
            {sistema.kind === "fail" && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {sistema.message}
              </p>
            )}
            {sistema.kind === "ok" && (
              <div>
                <ThemeEditor
                  value={sistema.value}
                  onChange={(value) => setSistema({ kind: "ok", value })}
                />
                <Button
                  className="mt-6"
                  onClick={guardarSistema}
                  disabled={guardandoSistema}
                >
                  {guardandoSistema ? t("saving") : t("saveSystem")}
                </Button>
              </div>
            )}
          </section>
        )}

        {puedeSistema && (
          <section className="rounded-md ring-1 ring-foreground/10 bg-card p-6 shadow-sm shadow-[rgba(16,32,64,0.06)] backdrop-blur">
            <h2 className="text-sm font-medium">{t("centroTitle")}</h2>
            <p className="mb-4 text-xs text-muted-foreground">{t("centroHint")}</p>

            {configCenters.kind === "loading" && (
              <p className="text-sm text-muted-foreground">{t("loading")}</p>
            )}
            {configCenters.kind === "fail" && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {t("centroLoadFail")}
              </p>
            )}
            {configCenters.kind === "none-active" && (
              <p className="text-sm text-muted-foreground">{t("centroEligeArriba")}</p>
            )}
            {configCenters.kind === "ok" && configCenters.centers.length === 0 && (
              <p className="text-sm text-muted-foreground">{t("centroVacio")}</p>
            )}
            {configCenters.kind === "ok" && configCenters.centers.length > 0 && (
              <div className={`grid grid-cols-1 gap-4 ${configCenters.centers.length > 1 ? "lg:grid-cols-2" : ""}`}>
                {configCenters.centers.map((c) => (
                  <AparienciaCentroCard
                    key={c.id}
                    centro={c}
                    canEdit={puedeSistema}
                  />
                ))}
              </div>
            )}
          </section>
        )}

      </div>
    </PageContainer>
  );
}
