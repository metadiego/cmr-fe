"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { getCentroPreferences, updateCentroPreferences } from "@/lib/api/preferences";
import type { ThemeConfig } from "@/lib/theme/config";
import { mezclarSoloTema } from "@/lib/theme/mezclar-capa";
import { apiErrorMessage } from "@/lib/api/errors";
import { ThemeEditor } from "@/components/theme/theme-editor";
import { SelfCheckInSettings } from "@/components/configuracion/self-check-in-settings";
import { DeskToolbarSettings } from "@/components/configuracion/desk-toolbar-settings";
import { CompanionAreasSettings } from "@/components/configuracion/companion-areas-settings";
import { SessionNumberInvoiceSetting } from "@/components/configuracion/session-number-invoice-setting";
import { KardexMonitorsSettings } from "@/components/configuracion/kardex-monitors-settings";
import { PrintHubSettings } from "@/components/configuracion/print-hub-settings";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ConfigCenter } from "@/hooks/use-config-centers";

type Estado<T> =
  | { kind: "loading" }
  | { kind: "ok"; value: T }
  | { kind: "fail"; message: string };

interface Props {
  centro: ConfigCenter;
  canEdit: boolean;
  // True when this is the ONLY center card on screen (one active center, not "Ambos"): spreads its
  // own controls across two columns instead of stacking them in one narrow column, so the space
  // freed by Sistema moving to its own full-width row (owner, 04-dic-2026) doesn't go empty. With
  // more than one center side by side, each card stays single-column — two 2-column cards side by
  // side would cramp both.
  wide?: boolean;
}

// One column of «Apariencia → Por centro», bound to a single center resolved by the header's
// active-center picker (hooks/use-config-centers.ts) — never its own selector. With "Ambos"
// active in the header, one of these renders per operational center, side by side.
export function AparienciaCentroCard({ centro, canEdit, wide }: Props) {
  const t = useTranslations("aparienciaCorporativa");
  const [estado, setEstado] = React.useState<Estado<ThemeConfig>>({ kind: "loading" });
  const originalRef = React.useRef<ThemeConfig | null>(null);
  const [guardando, setGuardando] = React.useState(false);
  // GET /preferences/center/:id still doesn't return whether the center is locked (only the
  // config) — the switch starts at false until the BE adds it. Only sent on PUT if touched in
  // THIS session, so saving just a color never un-locks a center that was already locked.
  const [bloqueado, setBloqueado] = React.useState(false);
  const [bloqueadoTocado, setBloqueadoTocado] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getCentroPreferences(centro.id)
      .then((c) => {
        if (!active) return;
        originalRef.current = c;
        setEstado({ kind: "ok", value: c });
      })
      .catch((e) => active && setEstado({ kind: "fail", message: apiErrorMessage(e) }));
    return () => {
      active = false;
    };
  }, [centro.id]);

  async function guardar() {
    if (estado.kind !== "ok") return;
    setGuardando(true);
    try {
      // Merge onto a FRESH read, not the copy loaded on mount: business keys of the same
      // envelope may have been changed by someone else since.
      await updateCentroPreferences(
        centro.id,
        mezclarSoloTema(await getCentroPreferences(centro.id), estado.value),
        bloqueadoTocado ? bloqueado : undefined,
      );
      setBloqueadoTocado(false);
      toast.success(t("savedCentro"));
    } catch (e) {
      toast.error(apiErrorMessage(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="rounded-md border p-4">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-medium">
        {centro.color && (
          <span
            aria-hidden
            className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
            style={{ backgroundColor: centro.color }}
          />
        )}
        {t("centroLabel")}: {centro.name}
      </h3>

      {estado.kind === "loading" && <p className="text-sm text-muted-foreground">{t("loading")}</p>}
      {estado.kind === "fail" && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {estado.message}
        </p>
      )}
      {estado.kind === "ok" && (
        <>
          <div className={wide ? "grid gap-8 lg:grid-cols-2" : undefined}>
            <div>
              <ThemeEditor value={estado.value} onChange={(value) => setEstado({ kind: "ok", value })} />

              <div className="mt-6 flex items-center gap-3 rounded-md border p-3">
                <Switch
                  id={`ap-bloqueado-${centro.id}`}
                  checked={bloqueado}
                  disabled={!canEdit}
                  onCheckedChange={(v) => {
                    setBloqueado(v);
                    setBloqueadoTocado(true);
                  }}
                  aria-label={t("lockLabel")}
                />
                <Label htmlFor={`ap-bloqueado-${centro.id}`} className="flex-1 cursor-pointer">
                  {t("lockLabel")}
                  <span className="block text-xs font-normal text-muted-foreground">{t("lockHint")}</span>
                </Label>
              </div>
              <Button className="mt-4" onClick={guardar} disabled={guardando}>
                {guardando ? t("saving") : t("saveCentro")}
              </Button>
            </div>

            <div className={wide ? "lg:border-l lg:pl-8" : undefined}>
              <SelfCheckInSettings centerId={centro.id} canEdit={canEdit} />
              <DeskToolbarSettings key={`desk-toolbar-${centro.id}`} centerId={centro.id} canEdit={canEdit} />
              <CompanionAreasSettings centerId={centro.id} canEdit={canEdit} />
              <SessionNumberInvoiceSetting key={centro.id} centerId={centro.id} canEdit={canEdit} />
              <KardexMonitorsSettings key={`kardex-${centro.id}`} centerId={centro.id} canEdit={canEdit} />
            </div>
          </div>

          <PrintHubSettings centerId={centro.id} centerName={centro.name} />
        </>
      )}
    </div>
  );
}
