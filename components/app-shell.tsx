"use client";

import { ConfirmHost } from "@/components/kit/confirm-host";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { isActive } from "@/lib/nav";
import { routeForClave } from "@/lib/nav/manifest";
import { screenPathOf } from "@/lib/nav/tab-routes";
import { useMenu } from "@/hooks/use-menu";
import { isAdmin, useMe } from "@/hooks/use-me";
import { MeProvider } from "@/components/me-provider";
import { ConfirmActionHost } from "@/components/confirm-action-host";
import { PastDayConfirmHost } from "@/components/caja/past-day-confirm-host";
import { MenuProvider } from "@/components/menu-provider";
import { BookingResultProvider } from "@/components/appointments-booking/booking-result-provider";
import { TooltipProvider } from "@/components/ui/tooltip-radix";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ReportIssueDialog } from "@/components/issue-reports/report-issue-dialog";
import { CenterSelector } from "@/components/center-selector";
import { SearchBar } from "@/components/search-bar";
import { UserMenu } from "@/components/user-menu";
import { LocaleSync } from "@/components/locale-sync";
import { AlertasBell } from "@/components/comunicaciones/alertas-bell";
import { useHasCustomBackground } from "@/components/presentation-provider";
import { cn } from "@/lib/utils";
import { PageTitleInShellContext } from "@/components/ui/page";
import { ShellCrumbProvider, type ShellCrumbValue } from "@/components/shell-crumb";
import { CenterAccessGate } from "@/components/center-access-gate";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";

// Shell ÚNICO: rail navy (AppSidebar) + inset con header y contenido. Reemplaza el
// esquema dual anterior (SiteHeader clásico / NavSidebar beta, alternados por
// una preferencia por dispositivo). El TooltipProvider envuelve todo el árbol:
// SidebarMenuButton pinta
// un Tooltip (tooltip-radix) en modo colapsado-a-iconos y sin este provider el
// colapso truena en runtime.
// Rutas públicas/auth que se pintan SIN el shell (sin rail ni header): son pantallas
// standalone (login, set-password, pendiente de aprobación). Antes el shell clásico las
// envolvía con una barra superior mínima; el rail navy completo aquí sobra y estorba.
// `/print` ES el documento de impresión (recibo, como el print.php del legado): con rail+header
// alrededor, el navegador tenía que ocultarlos a la hora de imprimir (truco frágil, distinto
// Chrome/Firefox); sin chrome que ocultar, el documento es SOLO el recibo desde el principio.
// `/check-in` is the public self check-in page (cmr-be #798): a patient opens it from a QR, no
// session at all — the rail/header would try (and fail) to resolve a logged-in user's /auth/me.
const BARE_PREFIXES = ["/login", "/auth", "/pending", "/print", "/check-in"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (BARE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return <>{children}</>;
  }
  // MeProvider envuelve TODO el shell (rail + header + página) para que compartan UNA sola sesión /auth/me.
  // Antes vivía en app/(app)/layout.tsx, DEBAJO del shell → el rail y el header quedaban FUERA del provider
  // y hacían sus propios fetches locales de /auth/me (useMe + useCan). Uno de esos fetches en estado no-ok
  // (carrera/transitorio) dejaba al rail sin permisos → buildNavGroups filtraba todo → nav vacío + "Iniciar
  // sesión" aunque la página (su propio provider) estuviera logueada. Una sola fuente elimina ese desfase.
  // MenuProvider mismo motivo, para /menu: sin él, el rail + el menú de usuario + el header + /configuration
  // (4 sitios) hacían su propio fetch de /menu cada uno — encontrado en vivo (2026-09-26) contribuyendo a
  // un 429 del BE (mismo cupo de throttle por usuario) en un endpoint sin relación.
  return (
    <MeProvider>
      <MenuProvider>
        <BookingResultProvider>
          <ShellChrome>{children}</ShellChrome>
          <ConfirmActionHost />
          <ConfirmHost />
          <PastDayConfirmHost />
        </BookingResultProvider>
      </MenuProvider>
    </MeProvider>
  );
}

function ShellChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tRoot = useTranslations();
  const menu = useMenu();
  const me = useMe();
  const session = me.kind === "ok" ? me.me : null;
  // Sesión válida (/auth/me respondió 200) pero SIN perfil: cuenta autenticada que el BE no resuelve a un
  // perfil con permisos (ni es master). Antes se veía una pantalla muda; ahora se avisa para diagnosticar
  // rápido (p. ej. cuenta sin perfil enlazado). Handoff atencion-usuarios-sin-perfil-rbac-handoff-be.
  const sinPerfil =
    me.kind === "ok" && !isAdmin(me.me) && !me.me.profileId && (me.me.permissions?.length ?? 0) === 0;

  // Título de sección: el ítem de menú activo más específico (path más largo que
  // matchea la ruta). Deriva del mismo menú del BE; sin match, se omite.
  const labelOf = (n: { customLabel?: string | null; labelKey: string }): string => {
    const custom = n.customLabel?.trim();
    if (custom) return custom;
    return tRoot.has(n.labelKey) ? tRoot(n.labelKey) : n.labelKey;
  };
  // Match against the FE-owned resolved route (not the BE path), so the section
  // title survives route renames (Phase 1+). Most specific (longest) route wins.
  // A page that declares a crumb (<ShellCrumb />) is a SUB-page even if the menu catalog has an entry
  // for its exact path (e.g. the catalog's "Facturación general" → /billing/invoices/new): then the
  // section is the closest entry ABOVE it, which the top bar links back to.
  const [crumb, setCrumb] = React.useState<ShellCrumbValue | null>(null);
  // A tab path (/billing/invoices/returns) is its screen (/billing/invoices): same title on every tab.
  const screen = screenPathOf(pathname);
  const here = screen.replace(/\/$/, "");
  const activeMatch = menu
    .map((m) => ({ item: m, route: routeForClave(m.slug, m.path) }))
    .filter(({ route }) => !!route && route !== "#" && isActive(screen, route))
    .filter(({ route }) => !crumb || route.replace(/\/$/, "") !== here)
    .sort((a, b) => b.route.length - a.route.length)[0];
  const active = activeMatch?.item;
  const sectionTitle = active ? labelOf(active) : "";
  const onSectionRoute = !!activeMatch && here === activeMatch.route.replace(/\/$/, "");
  // On the menu destination itself the top bar already names the page, so page headers hide
  // their own title (see PageTitleInShellContext). Same when the page's crumb replaces its title
  // (<ShellCrumb replacesTitle />). Other deeper routes keep theirs.
  const titleInShell = onSectionRoute || !!crumb?.replacesTitle;
  // Below the menu destination, the section title links back to it (breadcrumb), and the page can name
  // itself as the last crumb (<ShellCrumb />). Cleared on navigation by the page's own unmount.
  const sectionHref = activeMatch && !onSectionRoute ? activeMatch.route : undefined;

  // Pinned = the user's deliberate choice (header toggle / Ctrl+B), same cookie-backed state
  // shadcn always had. Peeking = hovering the collapsed rail (owner's request, 2026-09-23):
  // a transient, NEVER persisted override — the sidebar shows expanded while the mouse is over
  // it and collapses again the instant it leaves, without touching the pinned preference. Lifted
  // here (not inside AppSidebar) because SidebarProvider — the thing peeking has to control — is
  // the PARENT of AppSidebar.
  const [pinnedOpen, setPinnedOpen] = React.useState(true);
  const [peeking, setPeeking] = React.useState(false);
  const [reporting, setReporting] = React.useState(false);
  // NOT `onOpenChange={setPinnedOpen}`: SidebarProvider's toggle always computes its next value as
  // `!open`, and `open` here is the OR'd `pinnedOpen || peeking` — mid-peek that's `!true`, so a
  // real pin attempt (header button, Ctrl+B, SidebarRail, or the collapsed-icon click path) would
  // silently compute "false" again and never actually pin. Every toggle call in ui/sidebar.tsx is
  // a flip with no other caller passing an explicit value, so the argument here is meaningless —
  // flipping our OWN previous value is the only way a toggle mid-peek correctly pins open.
  const togglePinned = React.useCallback(() => setPinnedOpen((prev) => !prev), []);
  // Explicit (non-flip) collapse for colapsarAlInteractuar below: that one means "make sure it's
  // collapsed", not "toggle" — going through togglePinned there would flip it back OPEN if it
  // happened to already be collapsed. Peeking is never true when this fires (it can only be true
  // while the mouse is over the sidebar, and this runs on a pointerdown inside <main>, the
  // opposite side of the screen), so touching only pinnedOpen is correct here.
  const collapseNow = React.useCallback(() => setPinnedOpen(false), []);
  return (
    <TooltipProvider>
      {/* Aplica el idioma del usuario al arrancar (cookie ↔ /auth/me). No pinta nada. */}
      <LocaleSync />
      <SidebarProvider open={pinnedOpen || peeking} onOpenChange={togglePinned}>
        <AppSidebar onHoverChange={setPeeking} onReportIssue={() => setReporting(true)} />
        <ShellBody sectionTitle={sectionTitle} sectionHref={sectionHref} crumb={crumb?.label} crumbParents={crumb?.parents} session={session} sinPerfil={sinPerfil} onCollapseRequest={collapseNow}>
          <ShellCrumbProvider onChange={setCrumb}>
            <PageTitleInShellContext.Provider value={titleInShell}>
              <CenterAccessGate>{children}</CenterAccessGate>
            </PageTitleInShellContext.Provider>
          </ShellCrumbProvider>
        </ShellBody>
      </SidebarProvider>
      {/* Outside the sidebar: on a phone the sidebar is a sheet that closes, and would take the form with it. */}
      <ReportIssueDialog open={reporting} onOpenChange={setReporting} />
    </TooltipProvider>
  );
}

// Cuerpo del shell (dentro del SidebarProvider para poder plegar el menú). Al interactuar en el
// CONTENIDO de la derecha (`<main>`), el menú de la izquierda se pliega solo para dar más pantalla.
// Solo si está abierto (idempotente) y en su modo (escritorio: onCollapseRequest; móvil: setOpenMobile). Va
// en el <main>, NO en el header, para que abrir el menú desde el trigger no lo cierre en el acto.
function ShellBody({
  children,
  sectionTitle,
  sectionHref,
  crumb,
  crumbParents,
  session,
  sinPerfil,
  onCollapseRequest,
}: {
  children: React.ReactNode;
  sectionTitle: string;
  sectionHref?: string;
  crumb?: string | null;
  crumbParents?: { label: string; href: string }[];
  session: unknown;
  sinPerfil?: boolean;
  onCollapseRequest: () => void;
}) {
  const t = useTranslations("shell");
  const { open, openMobile, setOpenMobile, isMobile } = useSidebar();
  const hasCustomBackground = useHasCustomBackground();
  const colapsarAlInteractuar = React.useCallback(() => {
    if (isMobile) {
      if (openMobile) setOpenMobile(false);
    } else if (open) {
      onCollapseRequest();
    }
  }, [isMobile, open, openMobile, onCollapseRequest, setOpenMobile]);
  return (
    <SidebarInset>
      {/* Header blanco fijo en modo claro (no bg-background): el branding del centro sobreescribe
          --background a un índigo oscuro; forzamos blanco para el chrome tipo EHR. En modo oscuro
          (2026-09-24) ese problema no existe — el centro nunca definió un `.dark`, así que se pinta
          con `--card` (ya parte de la paleta carbón) en vez de quedar blanco a la fuerza. */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-white px-4 dark:bg-card">
        <SidebarTrigger />
        {sectionHref ? (
          <nav aria-label={t("breadcrumb")} className="flex min-w-0 items-center gap-1.5 text-sm">
            <Link
              href={sectionHref}
              className={cn("shrink-0 hover:text-foreground hover:underline underline-offset-4", crumb ? "font-medium text-muted-foreground" : "font-semibold")}
            >
              {sectionTitle}
            </Link>
            {crumb &&
              crumbParents?.map((p) => (
                <React.Fragment key={p.href}>
                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <Link
                    href={p.href}
                    className="shrink-0 font-medium text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
                  >
                    {p.label}
                  </Link>
                </React.Fragment>
              ))}
            {crumb && (
              <>
                <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span aria-current="page" className="truncate font-semibold">{crumb}</span>
              </>
            )}
          </nav>
        ) : (
          <span className="text-sm font-semibold">{sectionTitle}</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <CenterSelector />
          <SearchBar />
          {session ? <AlertasBell /> : null}
          <UserMenu />
        </div>
      </header>
      {/* Lienzo estándar off-white (EHR): opaco por default, cubre el --app-bg-image/video para que
          ninguna página lo deje traslucir. SOLO cuando el usuario (o su centro) eligió un fondo
          propio se afloja (translúcido + blur) para que se vea en los huecos alrededor de las
          tarjetas — el contenido en sí sigue leyéndose sobre `bg-card` opaco siempre, esta clase
          nunca lo toca. Interactuar aquí pliega el menú. Ver .personal/
          apariencia-personal-restaurar-y-bloqueo-de-centro-handoff.md. */}
      <main
        className={cn(
          // min-w-0: a wide table scrolls inside its card instead of widening the page.
          "min-w-0 flex-1 p-6",
          hasCustomBackground ? "bg-muted/75 backdrop-blur-sm" : "bg-background",
        )}
        onPointerDownCapture={colapsarAlInteractuar}
      >
        {sinPerfil ? (
          <div className="mx-auto mt-16 max-w-md rounded-md border border-warning/40 bg-warning/10 p-6 text-center">
            <p className="text-base font-semibold text-warning-foreground">{t("noProfileTitle")}</p>
            <p className="mt-2 text-sm text-muted-foreground">{t("noProfileBody")}</p>
          </div>
        ) : (
          children
        )}
      </main>
    </SidebarInset>
  );
}
