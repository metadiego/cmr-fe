"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Settings02Icon,
  DashboardSquare01Icon,
  UserCircleIcon,
  SquareLock02Icon,
  Logout03Icon,
} from "@hugeicons/core-free-icons";

import { setLocale } from "@/i18n/locale-actions";
import { locales, type Locale } from "@/i18n/config";
import { setMyLanguage, setMyTheme } from "@/lib/api/preferences";
import { toastError } from "@/lib/api/errors";
import { signOutAndLog } from "@/lib/auth/sign-out";
import { useMe } from "@/hooks/use-me";
import { useCan } from "@/hooks/use-can";
import { useMenu } from "@/hooks/use-menu";
import { routeForClave } from "@/lib/nav/manifest";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AvatarUploader } from "@/components/media/avatar-uploader";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Menú del avatar: concentra tema, idioma, ajustes de la app y cerrar sesión. Configurable —
// las opciones se agregan aquí (no dispersas por la barra). El hover muestra el usuario (hoy el
// BE solo expone el email; cuando exponga un nombre, se usa aquí sin más cambios).
export function UserMenu() {
  const t = useTranslations("userMenu");
  const tRoot = useTranslations();
  const router = useRouter();
  const me = useMe();
  const session = me.kind === "ok" ? me.me : null;
  const { can } = useCan();
  // «Configuración de la app» se deriva del MENÚ (no de un permiso fijo): visible solo si al usuario le
  // llega alguna sección de configuración (/configuracion/*) en /me/menu.
  const menu = useMenu();
  const puedeConfigurar = menu.some((m) => routeForClave(m.slug, m.path).startsWith("/configuration/"));
  const locale = useLocale() as Locale;
  const { theme, setTheme } = useTheme();

  const [signingOut, setSigningOut] = React.useState(false);
  const [photoOpen, setPhotoOpen] = React.useState(false);
  async function signOut() {
    setSigningOut(true);
    await signOutAndLog();
    // Navegación DURA (no router.replace): la suave dejaba el menú pegado en «Saliendo…» porque el header
    // no se remonta. Recargar en /login limpia del todo el estado de sesión.
    window.location.assign("/login");
  }

  if (!session) {
    return (
      <Link
        href="/login"
        className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium"
      >
        {t("signIn")}
      </Link>
    );
  }

  const email = session.email ?? "";
  // Nombre visible: nombre/apellido del perfil (cmr-be PR #221); si el login no tiene perfil
  // (nombre null, p. ej. cuentas master), cae a la parte antes de @ del email.
  const fullName = [session.name, session.lastName].filter(Boolean).join(" ").trim();
  const displayName = fullName || (email ? email.split("@")[0] : t("account"));
  const initials = (
    fullName
      ? `${session.name?.[0] ?? ""}${session.lastName?.[0] ?? ""}`
      : email || "?"
  )
    .slice(0, 2)
    .toUpperCase();

  // Idiomas elegibles: la lista que manda el BE en /auth/me (agregar un idioma es una fila del
  // BE, no un despliegue del FE). Si aún no cargó, cae a los locales compilados. Handoff idioma-por-usuario.
  const idiomas =
    session.idiomasDisponibles && session.idiomasDisponibles.length > 0
      ? session.idiomasDisponibles
      : (locales as readonly string[]);

  function changeLocale(next: string) {
    if (next === locale) return;
    // Doble escritura: la cookie (setLocale) hace que el render del servidor salga ya en el nuevo
    // idioma sin recargar; el PUT /me/preferences lo RECUERDA para esta persona en cualquier equipo.
    void setLocale(next as Locale).then(() => router.refresh());
    void setMyLanguage(next).catch((e) => toastError(e, tRoot));
  }

  function changeTheme(next: string) {
    // Doble escritura, como el idioma: setTheme lo aplica al instante en este navegador, y el PUT lo
    // GUARDA en el perfil para que viaje con la persona a cualquier equipo. Contrato: "claro" | "oscuro".
    setTheme(next);
    void setMyTheme(next === "dark" ? "oscuro" : "claro").catch((e) => toastError(e, tRoot));
  }

  return (
    <>
      <DropdownMenu>
        <Tooltip content={displayName}>
          <DropdownMenuTrigger
            aria-label={displayName}
            className="rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar className="size-8">
              {session.avatarUrl ? <AvatarImage src={session.avatarUrl} alt="" /> : null}
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
        </Tooltip>

        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-medium">{displayName}</span>
            {email ? (
              <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          {/* Idioma */}
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {t("language")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={locale} onValueChange={changeLocale}>
            {idiomas.map((l) => (
              <DropdownMenuRadioItem key={l} value={l}>
                {tRoot.has(`userMenu.lang_${l}`) ? t(`lang_${l}`) : l.toUpperCase()}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />

          {/* Tema — Claro/Oscuro, mismo patrón de radio group que el idioma. Elección explícita, no
              enableSystem: cambiar de tema solo porque el SO del usuario está en oscuro sería
              sorpresivo. Owner's request, 2026-09-24. */}
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {t("theme")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "light"} onValueChange={changeTheme}>
            <DropdownMenuRadioItem value="light">{t("themeLight")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">{t("themeDark")}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />

          {/* Ajustes de la app (rutas reales existentes) */}
          <DropdownMenuGroup>
            {/* «Configuración de la app» solo a quien tenga algo que configurar: el BE ya filtra el grupo
                g-configuracion por permiso en /me/menu (sus hijos son /configuracion/*). Si no le llega
                ninguna sección, no hay nada que abrir. Derivado del menú, no de un permiso fijo:
                conceder una sola sección hace aparecer el ítem solo. Handoff configuracion-delicada-solo-admin. */}
            {puedeConfigurar && (
              <DropdownMenuItem asChild>
                <Link href="/configuration">
                  <HugeiconsIcon icon={Settings02Icon} className="size-4" />
                  {t("appSettings")}
                </Link>
              </DropdownMenuItem>
            )}
            {/* Módulos de tablero = administración de tableros: solo quien los administra. Un call-center
                que solo hace Citas no debe verlo. */}
            {can("tablero.admin") && (
              <DropdownMenuItem asChild>
                <Link href="/configuration/board-modules">
                  <HugeiconsIcon icon={DashboardSquare01Icon} className="size-4" />
                  {t("boardModules")}
                </Link>
              </DropdownMenuItem>
            )}
            {/* The photo is the person's own; colors and background are the whole app's, set by an admin in
                Configuration. See docs/specs/app-wide-look.md */}
            <DropdownMenuItem onSelect={() => setPhotoOpen(true)}>
              <HugeiconsIcon icon={UserCircleIcon} className="size-4" />
              {t("profilePhoto")}
            </DropdownMenuItem>
            {/* Cambiar la propia contraseña sin depender del admin: antes solo se llegaba a /change-password
                cuando el sistema forzaba el cambio. Handoff configuracion-y-cambiar-clave. */}
            <DropdownMenuItem asChild>
              <Link href="/change-password">
                <HugeiconsIcon icon={SquareLock02Icon} className="size-4" />
                {t("changePassword")}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={signOut} disabled={signingOut}>
            <HugeiconsIcon icon={Logout03Icon} className="size-4" />
            {signingOut ? t("signingOut") : t("signOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("profilePhoto")}</DialogTitle>
            <DialogDescription>{t("profilePhotoHint")}</DialogDescription>
          </DialogHeader>
          <AvatarUploader />
        </DialogContent>
      </Dialog>
    </>
  );
}
