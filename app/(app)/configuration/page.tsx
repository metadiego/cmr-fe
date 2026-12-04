"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  PaintBoardIcon, Menu01Icon, DashboardSquare01Icon, InvoiceIcon, ListSettingIcon,
  PrinterIcon, UserAccountIcon, Briefcase01Icon, CheckListIcon, StethoscopeIcon, Pulse01Icon, CallIcon, PackageIcon, ArrowRight01Icon, Notification01Icon,
} from "@hugeicons/core-free-icons";

import { useMenu } from "@/hooks/use-menu";
import { routeForClave } from "@/lib/nav/manifest";
import { PageContainer, PageHeader } from "@/components/ui/page";

// Índice de Configuración: la puerta de entrada a todo lo configurable. Se pintan SOLO las secciones que
// el BE le manda a esta persona en /me/menu (grupo g-configuracion), NO las nueve fijas: así, al abrir
// una tarjeta, nunca se topa con un 403, y conceder una sola sección la hace aparecer sin tocar el FE.
// Cada entrada aporta su icono y sus textos; el menú decide cuáles se ven. Handoff configuracion-delicada-solo-admin.
const SECCIONES = [
  { href: "/configuration/appearance", icon: PaintBoardIcon, key: "apariencia" },
  { href: "/configuration/menu", icon: Menu01Icon, key: "menu" },
  { href: "/configuration/boards", icon: DashboardSquare01Icon, key: "tableros" },
  { href: "/configuration/invoice", icon: InvoiceIcon, key: "factura" },
  { href: "/configuration/numbering", icon: ListSettingIcon, key: "numeracion" },
  { href: "/configuration/formats", icon: PrinterIcon, key: "formatos" },
  { href: "/configuration/patient-fields", icon: UserAccountIcon, key: "datosPaciente" },
  { href: "/configuration/required-fields", icon: CheckListIcon, key: "requeridos" },
  { href: "/configuration/nursing-panel", icon: StethoscopeIcon, key: "panelEnfermeria" },
  { href: "/configuration/nursing-statuses", icon: Pulse01Icon, key: "nurseStatusTypes" },
  { href: "/configuration/functions", icon: Briefcase01Icon, key: "functions" },
  { href: "/configuration/callcenter", icon: CallIcon, key: "callcenter" },
  { href: "/configuration/legacy-packages", icon: PackageIcon, key: "legacyPackagesConfig" },
  { href: "/configuration/alert-types", icon: Notification01Icon, key: "alertTypes" },
] as const;

export default function ConfiguracionIndexPage() {
  const t = useTranslations("configIndex");
  const menu = useMenu();
  // Rutas de configuración que el BE le manda a esta persona; el índice se limita a esas.
  // Se comparan RUTAS RESUELTAS (routeForClave) porque el BE sigue mandando paths viejos (/configuracion/*)
  // mientras el FE ya usa /configuration/* — sin resolver, el índice no mostraría nada.
  const rutasDelMenu = new Set(menu.map((m) => routeForClave(m.slug, m.path)));
  const visibles = SECCIONES.filter((s) => rutasDelMenu.has(s.href));
  const ready = menu.length > 0;

  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("subtitle")} />

      {ready && visibles.length === 0 ? (
        <p className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("sinAcceso")}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="group flex items-start gap-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-4 transition-colors hover:bg-accent/40"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <HugeiconsIcon icon={s.icon} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-medium">
                  {t(`sec.${s.key}.title`)}
                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{t(`sec.${s.key}.desc`)}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
