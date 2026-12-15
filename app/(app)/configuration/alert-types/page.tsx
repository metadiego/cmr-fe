"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  listTiposAlerta,
  actualizarTipoAlerta,
  type TipoAlerta,
} from "@/lib/api/comunicaciones";
import { toastError } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { ConfigGuard } from "@/components/configuracion/config-guard";
import { Panel, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// cmr-be #829 (handoff .personal/handoff-catalogo-tipos-de-alerta.md): hasta ahora un tipo de
// alerta solo se encendía/apagaba por API (así se apagaron cola.espera_larga y
// cola.siguiente_terapia el 03-dic-2026). El estatuto pide UI para todo el CRUD de la API, así que
// esta pantalla cubre el PUT /communications/alert-types/:id completo (active, severidad, color,
// ícono). Los nombres de cada tipo viven en SU PROPIO namespace de i18n (alertTypesConfig.nombre.*),
// deliberadamente separado de `alerta.tipo.*` que lee la campana (lib/api/comunicaciones.ts,
// components/comunicaciones/alertas-bell.tsx): los tres tipos que la campana compone con datos por
// alerta (paciente, minutos) deben seguir mostrando ESE texto ahí, no un nombre genérico de tipo —
// agregar sus labelKey al namespace compartido rompería eso. Esta pantalla no toca ese namespace.
const SEVERIDADES = ["info", "warning", "critica"] as const;
const COLORES = ["verde", "ambar", "rojo", "azul", "violeta", "gris"] as const;
const COLOR_SWATCH: Record<(typeof COLORES)[number], string> = {
  verde: "var(--success)",
  ambar: "var(--warning)",
  rojo: "var(--destructive)",
  azul: "var(--info)",
  violeta: "#8b5cf6",
  gris: "var(--muted-foreground)",
};

export default function AlertTypesConfigPage() {
  const t = useTranslations("alertTypesConfig");
  const tRoot = useTranslations();
  const { can } = useCan();
  const puedeEditar = can("alerts.config") || can("*");
  const { state, reload } = useResource(() => listTiposAlerta(), []);

  const grupos = React.useMemo(() => {
    if (state.kind !== "ok") return [];
    const by = new Map<string, TipoAlerta[]>();
    for (const tp of state.data) {
      const key = tp.domain ?? "otras";
      by.set(key, [...(by.get(key) ?? []), tp]);
    }
    return [...by.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([domain, tipos]) => ({ domain, tipos: tipos.sort((a, b) => a.slug.localeCompare(b.slug)) }));
  }, [state]);

  async function patch(tp: TipoAlerta, body: Parameters<typeof actualizarTipoAlerta>[1]) {
    try {
      await actualizarTipoAlerta(tp.id, body);
      toast.success(t("updated"));
      reload();
    } catch (e) {
      toastError(e, tRoot);
    }
  }

  return (
    <ConfigGuard permiso="alerts.read">
      <PageContainer>
        <PageHeader title={t("title")} description={t("help")} />

        {state.kind === "loading" && <LoadingPanel rows={5} />}
        {state.kind === "fail" && <ErrorState message={state.message} />}
        {state.kind === "ok" && grupos.length === 0 && <EmptyState>{t("empty")}</EmptyState>}

        {grupos.map(({ domain, tipos }) => (
          <Panel key={domain} title={t.has(`dominio.${domain}`) ? t(`dominio.${domain}`) : domain}>
            <div className="divide-y">
              {tipos.map((tp) => (
                <TipoAlertaRow key={tp.id} tipo={tp} puedeEditar={puedeEditar} onPatch={(body) => patch(tp, body)} />
              ))}
            </div>
          </Panel>
        ))}
      </PageContainer>
    </ConfigGuard>
  );
}

function TipoAlertaRow({
  tipo,
  puedeEditar,
  onPatch,
}: {
  tipo: TipoAlerta;
  puedeEditar: boolean;
  onPatch: (body: Parameters<typeof actualizarTipoAlerta>[1]) => Promise<void>;
}) {
  const t = useTranslations("alertTypesConfig");
  const [busy, setBusy] = React.useState(false);
  const nombreKey = `nombre.${tipo.slug.replace(/\./g, "_")}`;
  const nombre = t.has(nombreKey) ? t(nombreKey) : tipo.slug;

  async function run(body: Parameters<typeof actualizarTipoAlerta>[1]) {
    setBusy(true);
    try {
      await onPatch(body);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-48 flex-1">
        <p className="text-sm font-medium">{nombre}</p>
        <p className="font-mono text-xs text-muted-foreground">{tipo.slug}</p>
      </div>

      <Select value={tipo.defaultSeverity} disabled={!puedeEditar || busy} onValueChange={(v) => run({ defaultSeverity: v as (typeof SEVERIDADES)[number] })}>
        <SelectTrigger className="w-36" aria-label={t("severity")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SEVERIDADES.map((s) => (
            <SelectItem key={s} value={s}>{t(`severidad.${s}`)}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={tipo.color ?? "gris"} disabled={!puedeEditar || busy} onValueChange={(v) => run({ color: v as (typeof COLORES)[number] })}>
        <SelectTrigger className="w-32" aria-label={t("color")}>
          <span className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-full border border-border/50" style={{ backgroundColor: COLOR_SWATCH[(tipo.color ?? "gris") as (typeof COLORES)[number]] }} aria-hidden />
            <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent>
          {COLORES.map((c) => (
            <SelectItem key={c} value={c}>
              <span className="flex items-center gap-2">
                <span className="size-3 shrink-0 rounded-full border border-border/50" style={{ backgroundColor: COLOR_SWATCH[c] }} aria-hidden />
                {t(`colores.${c}`)}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Input
        defaultValue={tipo.icon ?? ""}
        disabled={!puedeEditar || busy}
        aria-label={t("icon")}
        className="w-32"
        placeholder={t("iconPlaceholder")}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v !== (tipo.icon ?? "")) run({ icon: v });
        }}
      />

      <Switch checked={tipo.active} disabled={!puedeEditar || busy} onCheckedChange={(v) => run({ active: v })} aria-label={t("active")} />
    </div>
  );
}
