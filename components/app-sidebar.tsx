"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Bug01Icon, Stethoscope02Icon, ArrowRight01Icon, SidebarLeft01Icon } from "@hugeicons/core-free-icons";

import { isActive } from "@/lib/nav";
import { routeForClave } from "@/lib/nav/manifest";
import { resolveMenuIcon } from "@/lib/menu-icons";
import { buildNavGroups, type NavNode } from "@/lib/nav/nav-groups";
import { useMenu } from "@/hooks/use-menu";
import { useMe } from "@/hooks/use-me";
import { useCan } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

// Estado de expandido/colapsado del nav plegable — SOLO en memoria, nunca persistido. Por defecto
// TODO colapsado. Antes se recordaba en localStorage entre sesiones; con el rail que ahora se abre
// solo con pasar el mouse (owner's request, 2026-09-23), recordarlo hacía que cada peek mostrara
// acumulado TODO lo que se hubiera abierto alguna vez — un peek rápido debe mostrar el menú limpio
// cada vez, no el árbol entero desplegado. `resetAll` se llama al empezar un peek.
function useNavOpenState() {
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const setClaveOpen = React.useCallback((clave: string, next: boolean) => {
    setOpen((prev) => ({ ...prev, [clave]: next }));
  }, []);
  const resetAll = React.useCallback(() => setOpen({}), []);
  return { isOpen: (c: string) => open[c] === true, setClaveOpen, resetAll };
}

// Animación de altura (Radix Collapsible) — keyframes en globals.css.
const COLLAPSE_ANIM =
  "overflow-hidden data-[state=open]:animate-[collapsible-down_180ms_ease-out] data-[state=closed]:animate-[collapsible-up_180ms_ease-out]";

// Rail navy, shell ÚNICO. La barra se construye ENTERA desde el catálogo de menú del BE
// (`GET /menu`, useMenu()) filtrado por permisos en el FE — decisión «los accesos los decide el
// frontend» (docs/specs/accesos-los-decide-el-frontend.md). Ya NO hay lista de rutas a mano: la
// agrupación por dominio (raíces g-*/contenedores con hijos, incluido el bucket `en-desarrollo`
// del catálogo, gateado por el permiso `menu.desarrollo`) vive en lib/nav/nav-groups.ts
// (buildNavGroups) y se testea ahí. El respaldo del esquema anterior:
// docs/specs/backups/nav-manifest-y-buckets-respaldo-2026-09-03.md.

export function AppSidebar({
  onHoverChange,
  onReportIssue,
}: {
  onHoverChange?: (hovering: boolean) => void;
  onReportIssue: () => void;
}) {
  const pathname = usePathname();
  const tRoot = useTranslations();
  const t = useTranslations("nav");
  const menu = useMenu();
  const me = useMe();
  const { can } = useCan();
  const { state: sidebarState, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const navOpen = useNavOpenState();
  // En modo icono (rail colapsado) forzamos abierto: si no, no habría destinos que
  // mostrar. En modo expandido respetamos la preferencia (por defecto cerrado).
  const effOpen = (clave: string) =>
    sidebarState === "collapsed" ? true : navOpen.isOpen(clave);
  const session = me.kind === "ok" ? me.me : null;

  // Grupos del catálogo (raíces grupo/contenedor con hijos visibles), ya filtrado por permisos.
  const domainGroups = buildNavGroups(menu, can);

  // Etiqueta visible: customLabel (nombre libre) pisa la clave i18n; si no, traducir.
  const labelOf = (n: { customLabel?: string | null; labelKey: string }): string => {
    const custom = n.customLabel?.trim();
    if (custom) return custom;
    return tRoot.has(n.labelKey) ? tRoot(n.labelKey) : n.labelKey;
  };
  // Icono de SECCIÓN (categoría de primer nivel). Homogéneo: solo las secciones llevan icono;
  // los enlaces a cada pantalla NO. Resuelto del nombre curado del grupo (lib/menu-icons.ts).
  const sectionIcon = (n: NavNode) => {
    const ic = resolveMenuIcon(n.icon);
    return ic ? <HugeiconsIcon icon={ic} className="size-4 shrink-0 opacity-90" /> : null;
  };

  // Hijos de un grupo, recursivo dentro de SidebarMenuSub (soporta N niveles).
  // Un ítem con hijos es plegable (Collapsible); una hoja es un enlace.
  const renderSub = (nodes: NavNode[]): React.ReactNode =>
    nodes.map((n) =>
      n.type === "separador" ? (
        <SidebarSeparator key={n.slug} />
      ) : n.children.length > 0 ? (
        <Collapsible
          key={n.slug}
          asChild
          open={effOpen(n.slug)}
          onOpenChange={(o) => navOpen.setClaveOpen(n.slug, o)}
          className="group/subitem"
        >
          <SidebarMenuSubItem>
            <CollapsibleTrigger asChild>
              <SidebarMenuSubButton className="cursor-pointer font-medium">
                <span>{labelOf(n)}</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  className="ml-auto size-3.5 shrink-0 opacity-60 transition-transform duration-200 group-data-[state=open]/subitem:rotate-90"
                />
              </SidebarMenuSubButton>
            </CollapsibleTrigger>
            <CollapsibleContent className={COLLAPSE_ANIM}>
              <SidebarMenuSub>{renderSub(n.children)}</SidebarMenuSub>
            </CollapsibleContent>
          </SidebarMenuSubItem>
        </Collapsible>
      ) : (
        <SidebarMenuSubItem key={n.slug}>
          <SidebarMenuSubButton
            asChild
            isActive={isActive(pathname, routeForClave(n.slug, n.path))}
          >
            <Link href={routeForClave(n.slug, n.path)}>
              <span>{labelOf(n)}</span>
            </Link>
          </SidebarMenuSubButton>
        </SidebarMenuSubItem>
      ),
    );

  // Hijos directos de una raíz de grupo, en el SidebarMenu del grupo. Un ítem con
  // hijos es plegable (segundo nivel); una hoja es un enlace.
  const renderTop = (nodes: NavNode[]): React.ReactNode =>
    nodes.map((n) =>
      n.type === "separador" ? (
        <SidebarSeparator key={n.slug} />
      ) : n.children.length > 0 ? (
        <Collapsible
          key={n.slug}
          asChild
          open={effOpen(n.slug)}
          onOpenChange={(o) => navOpen.setClaveOpen(n.slug, o)}
          className="group/item"
        >
          <SidebarMenuItem>
            <CollapsibleTrigger asChild>
              <SidebarMenuButton tooltip={labelOf(n)} className="cursor-pointer">
                <span>{labelOf(n)}</span>
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  className="ml-auto size-4 shrink-0 opacity-60 transition-transform duration-200 group-data-[state=open]/item:rotate-90"
                />
              </SidebarMenuButton>
            </CollapsibleTrigger>
            <CollapsibleContent className={COLLAPSE_ANIM}>
              <SidebarMenuSub>{renderSub(n.children)}</SidebarMenuSub>
            </CollapsibleContent>
          </SidebarMenuItem>
        </Collapsible>
      ) : (
        <SidebarMenuItem key={n.slug}>
          <SidebarMenuButton
            asChild
            isActive={isActive(pathname, routeForClave(n.slug, n.path))}
            tooltip={labelOf(n)}
          >
            <Link href={routeForClave(n.slug, n.path)}>
              <span>{labelOf(n)}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ),
    );

  // Una SECCIÓN plegable: la etiqueta del grupo es el disparador (chevron), su
  // contenido (los ítems) se expande/colapsa. Reutilizada por grupos de dominio y
  // por los buckets de desarrollo.
  const renderSection = (
    g: NavNode,
    children: React.ReactNode,
  ): React.ReactNode => (
    <Collapsible
      key={g.slug}
      open={effOpen(g.slug)}
      onOpenChange={(o) => navOpen.setClaveOpen(g.slug, o)}
      className="group/section"
    >
      <SidebarGroup>
        {/* Cabecera de categoría: icono + etiqueta destacada (mayúsculas/semibold/alto contraste)
            para separarla con claridad de los enlaces de cada pantalla. */}
        <SidebarGroupLabel
          asChild
          className="text-xs font-semibold uppercase tracking-wide text-sidebar-foreground"
        >
          <CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-2 hover:text-sidebar-foreground">
            {sectionIcon(g)}
            <span className="flex-1 truncate text-left">{labelOf(g)}</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              className="size-3.5 shrink-0 opacity-60 transition-transform duration-200 group-data-[state=open]/section:rotate-90"
            />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent className={COLLAPSE_ANIM}>
          <SidebarGroupContent>
            <SidebarMenu>{children}</SidebarMenu>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );

  const fullName = session
    ? [session.name, session.lastName].filter(Boolean).join(" ").trim()
    : "";
  const displayName = session
    ? fullName || (session.email ? session.email.split("@")[0] : "")
    : "";

  // Hover-to-peek (desktop only — touch has no hover, and mobile renders in a Sheet that ignores
  // this anyway): entering the rail WHILE COLLAPSED opens it; leaving closes it again. Only guards
  // on "collapsed" so re-entering an already PINNED-open sidebar (header toggle) never resets
  // sections the user deliberately expanded. Every peek starts from a clean, fully-collapsed menu
  // (resetAll) so it never shows whatever was left open from a previous visit or a previous peek.
  const handleMouseEnter =
    isMobile || sidebarState !== "collapsed"
      ? undefined
      : () => {
          navOpen.resetAll();
          onHoverChange?.(true);
        };
  const handleMouseLeave = isMobile ? undefined : () => onHoverChange?.(false);

  return (
    <Sidebar collapsible="icon" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      <SidebarHeader>
        {/* Cabecera: marca a la izquierda + botón para plegar/desplegar. Al colapsar (icon) la marca se
            oculta y el botón queda centrado para poder VOLVER a abrir. También se pliega con el rail del
            borde (SidebarRail) y con Ctrl/Cmd+B. */}
        <div className="flex items-center gap-1">
          <Link
            href="/"
            className="flex flex-1 items-center gap-2 px-2 py-1.5 font-semibold tracking-tight group-data-[collapsible=icon]:hidden"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
              <HugeiconsIcon icon={Stethoscope02Icon} className="size-4" />
            </span>
            <span className="text-base">CMR</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            aria-label={sidebarState === "collapsed" ? t("expandNav") : t("collapseNav")}
            title={sidebarState === "collapsed" ? t("expandNav") : t("collapseNav")}
            className="size-8 shrink-0 text-sidebar-foreground/70 hover:text-sidebar-foreground group-data-[collapsible=icon]:mx-auto"
          >
            <HugeiconsIcon
              icon={SidebarLeft01Icon}
              className="size-4 transition-transform duration-200 group-data-[collapsible=icon]:rotate-180"
            />
          </Button>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {/* Todo el menú sale del catálogo (GET /menu) filtrado por permisos. El bucket
            «En desarrollo» es otra raíz del catálogo (perm menu.desarrollo), no un caso especial. */}
        {sidebarState === "collapsed" ? (
          // COMPRIMIDO: rail limpio de ICONOS de categoría (tooltip = nombre). No texto cortado.
          // Clic en un icono → abre esa categoría y despliega el menú. Con mouse esto ya no se
          // alcanza en la práctica: el hover-peek expande el árbol completo (con etiquetas reales)
          // ANTES de que un clic pueda llegar, así que el mouse termina clicando ahí en vez de acá
          // — mejor experiencia (ve el nombre antes de elegir), no una regresión. Sigue sirviendo
          // para navegación por teclado (Tab+Enter no pasa por mouseenter).
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {domainGroups.map((g) => (
                  <SidebarMenuItem key={g.slug}>
                    <SidebarMenuButton
                      tooltip={labelOf(g)}
                      isActive={g.children.some((c) => isActive(pathname, routeForClave(c.slug, c.path)))}
                      onClick={() => {
                        navOpen.setClaveOpen(g.slug, true);
                        toggleSidebar();
                      }}
                    >
                      {sectionIcon(g) ?? <span className="grid size-4 place-items-center text-[10px] font-bold">{labelOf(g).charAt(0)}</span>}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : (
          // EXPANDIDO: secciones plegables con etiqueta e hijos.
          domainGroups.map((g) => renderSection(g, renderTop(g.children)))
        )}
      </SidebarContent>

      <SidebarFooter>
        {session ? (
          <div className="flex flex-col gap-2 group-data-[collapsible=icon]:items-center">
            <div className="min-w-0 px-2 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-medium text-sidebar-foreground">
                {displayName}
              </p>
              {session.email ? (
                <p className="truncate text-xs text-sidebar-foreground/60">
                  {session.email}
                </p>
              ) : null}
            </div>
            {/* «Report a problem», on every screen. Here and not floating in the bottom-right corner, where it
                would cover the Save buttons of the screens with a sticky footer. */}
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip={t("reportIssue")}
                  className="cursor-pointer"
                  onClick={() => {
                    if (isMobile) setOpenMobile(false);
                    onReportIssue();
                  }}
                >
                  <HugeiconsIcon icon={Bug01Icon} className="size-4 shrink-0" />
                  <span>{t("reportIssue")}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            {/* Signing out lives only in the avatar menu (user-menu.tsx; owner, 27-dec-2026). */}
            {/* Marca de versión: qué build sirve el navegador AHORA. Permite confirmar en un vistazo
                si la pantalla tiene ya el arreglo desplegado. Handoff atencion-la-segunda-casilla. */}
            <p className="px-2 font-mono text-[10px] text-sidebar-foreground/40 group-data-[collapsible=icon]:hidden">
              build {process.env.NEXT_PUBLIC_BUILD_SHA}
            </p>
          </div>
        ) : (
          <Button size="sm" className="w-full" asChild>
            <Link href="/login">{t("signIn")}</Link>
          </Button>
        )}
      </SidebarFooter>
      {/* Rail del borde: franja fina en el filo del menú; clic para plegar/desplegar (patrón shadcn). */}
      <SidebarRail />
    </Sidebar>
  );
}
