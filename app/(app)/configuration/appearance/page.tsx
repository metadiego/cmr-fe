"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useConfirm } from "@/components/kit/confirm-host";
import { toast } from "sonner";

import {
  getSystemPreferences,
  updateSystemPreferences,
  listOverrides,
  createOverride,
  deleteOverride,
  type Override,
} from "@/lib/api/preferences";
import type { ThemeConfig } from "@/lib/theme/config";
import { mezclarSoloTema } from "@/lib/theme/mezclar-capa";
import { AparienciaCentroCard } from "@/components/configuracion/apariencia-centro-card";
import { useCan } from "@/hooks/use-can";
import { useConfigCenters } from "@/hooks/use-config-centers";
import { apiErrorMessage } from "@/lib/api/errors";
import { formatFechaSolo } from "@/lib/format/fecha";
import { ThemeEditor } from "@/components/theme/theme-editor";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// APARIENCIA CORPORATIVA: las capas que NO son del usuario — sistema (lo que ven todos por defecto),
// centro (cada oficina) y los overrides temporales, que mientras están activos pisan a todo el mundo.
// La apariencia PERSONAL vive en /settings/appearance y se llega desde el avatar.
//
// Las claves que se editan aquí son SOLO las de tema; el `config` de cada capa es un sobre libre que
// también lleva ajustes de negocio (p. ej. `facturacion.exigirCobroAntesDeEmitir` en la capa centro), así
// que se lee, se mezcla y se escribe. Pisar el sobre entero rompería la facturación del centro.
// See docs/specs/apariencia-personal-en-el-avatar-y-corporativa-en-configuracion.md

/** Lo que puede estar pasando con cada capa mientras se lee del BE. */
type Estado<T> =
  | { kind: "loading" }
  | { kind: "ok"; value: T }
  | { kind: "fail"; message: string };

export default function AparienciaCorporativaPage() {
  const t = useTranslations("aparienciaCorporativa");
  const confirm = useConfirm();
  const { can } = useCan();
  const puedeSistema = can("preferences.update") || can("*");
  // Los overrides los crea y quita quien puede escribir preferencias corporativas (el BE los reserva a
  // super_admin). Se usa el permiso que EXISTE en el catálogo, no uno inventado.
  const puedeOverride = can("preferences.create") || can("*");

  // --- capa SISTEMA ---
  const [sistema, setSistema] = React.useState<Estado<ThemeConfig>>({ kind: "loading" });
  const originalSistema = React.useRef<ThemeConfig | null>(null);
  const [guardandoSistema, setGuardandoSistema] = React.useState(false);

  // --- capa CENTRO: sigue al selector del encabezado (Bayamón | Caguas | Ambos), nunca un
  // selector propio — un admin que ve Caguas arriba pero edita Bayamón aquí fue el bug que
  // cerró esto (handoff apariencia-sigue-al-centro-activo, 03-dic-2026). Un ConfigCenter por
  // columna; con "Ambos" en el encabezado, useConfigCenters() devuelve más de uno.
  const configCenters = useConfigCenters();

  // --- OVERRIDES ---
  const [overrides, setOverrides] = React.useState<Override[]>([]);
  const [nombreOverride, setNombreOverride] = React.useState("");
  const [hastaOverride, setHastaOverride] = React.useState("");
  const [creando, setCreando] = React.useState(false);

  React.useEffect(() => {
    getSystemPreferences()
      .then((c) => {
        originalSistema.current = c;
        setSistema({ kind: "ok", value: c });
      })
      .catch((e) => setSistema({ kind: "fail", message: apiErrorMessage(e) }));
    if (puedeOverride) listOverrides().then(setOverrides).catch(() => setOverrides([]));
  }, [puedeOverride]);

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

  async function crearOverride() {
    if (sistema.kind !== "ok" || !nombreOverride.trim()) return;
    setCreando(true);
    try {
      const nuevo = await createOverride({
        name: nombreOverride.trim(),
        config: mezclarSoloTema(null, sistema.value),
        ...(hastaOverride ? { validUntil: hastaOverride } : {}),
      });
      setOverrides((prev) => [nuevo, ...prev]);
      setNombreOverride("");
      setHastaOverride("");
      toast.success(t("overrideCreated"));
    } catch (e) {
      toast.error(apiErrorMessage(e));
    } finally {
      setCreando(false);
    }
  }

  async function quitarOverride(o: Override) {
    // Un DELETE que le cambia la pantalla a todo el mundo al instante y no se puede deshacer: se
    // pregunta, igual que antes de borrar un rol o revocar un centro.
    const ok = await confirm({ title: t("overrideRemoveConfirm", { nombre: o.name || o.id }), destructive: true });
    if (!ok) return;
    const id = o.id;
    try {
      await deleteOverride(id);
      setOverrides((prev) => prev.filter((o) => o.id !== id));
      toast.success(t("overrideRemoved"));
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
  }

  if (!puedeSistema && !puedeOverride) {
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
                  wide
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
              <div className={`grid gap-4 ${configCenters.centers.length > 1 ? "lg:grid-cols-2" : ""}`}>
                {configCenters.centers.map((c) => (
                  <AparienciaCentroCard
                    key={c.id}
                    centro={c}
                    canEdit={puedeSistema}
                    wide={configCenters.centers.length === 1}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {puedeOverride && (
          <section className="rounded-md ring-1 ring-foreground/10 bg-card p-6 shadow-sm shadow-[rgba(16,32,64,0.06)] backdrop-blur">
            <h2 className="text-sm font-medium">{t("overrideTitle")}</h2>
            <p className="mb-4 text-xs text-muted-foreground">{t("overrideHint")}</p>

            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-56 flex-1 space-y-2">
                <Label htmlFor="ov-nombre">{t("overrideName")}</Label>
                <Input
                  id="ov-nombre"
                  value={nombreOverride}
                  onChange={(e) => setNombreOverride(e.target.value)}
                  placeholder={t("overrideNamePlaceholder")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ov-hasta">{t("overrideUntil")}</Label>
                <DatePicker
                  id="ov-hasta"
                  value={hastaOverride}
                  onChange={setHastaOverride}
                  clearable
                />
              </div>
              <Button
                onClick={crearOverride}
                disabled={creando || !nombreOverride.trim() || sistema.kind !== "ok"}
              >
                {creando ? t("saving") : t("overrideCreate")}
              </Button>
            </div>

            <ul className="mt-6 divide-y">
              {overrides.length === 0 && (
                <li className="py-3 text-sm text-muted-foreground">{t("overrideEmpty")}</li>
              )}
              {overrides.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{o.name || o.id}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.validUntil
                        ? t("overrideUntilValue", { fecha: formatFechaSolo(o.validUntil) })
                        : t("overrideNoEnd")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => quitarOverride(o)}
                  >
                    {t("overrideRemove")}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </PageContainer>
  );
}
