import { apiFetch } from "./client";
import type { ThemeConfig } from "@/lib/theme/config";
import { userLayerForPut } from "@/lib/preferences/user-layer";

// Config por capas (#51). The BE resolves the effective config by precedence
// (usuario → centro → sistema) and returns it; the FE only paints it. Only `sistema` has a look, and the
// user layer keeps language, light/dark and start screen (docs/specs/app-wide-look.md).

export interface PublicPreferences {
  effective: ThemeConfig;
}

export interface PreferenceLayers {
  sistema?: ThemeConfig | null;
  // `centro`/`usuario` are opaque-to-api-ingles at the TOP level but "center"/"user" happen to be in
  // its shared field map, so /me/preferences answers with these two translated to English while
  // `sistema` stays Spanish — verified live, same pattern as agenda-dia's
  // columns/rows split. Fixed here; was wrongly typed `centro`/`usuario` before (silently broke
  // setMyLanguage's read of the user's own layer).
  center?: ThemeConfig | null;
  user?: ThemeConfig | null;
}

export interface MyPreferences {
  effective: ThemeConfig;
  layers: PreferenceLayers;
  // Tema RESUELTO por el BE (igual que el idioma): "claro" por defecto; gana la elección del usuario en
  // cualquier máquina; un valor raro cae en "claro". El FE lo aplica al arrancar. Handoff be-el-tema-arranca-en-claro.
  tema?: string;
  // The same value if the v2 API translates the key to English. Read through
  // lib/theme/app-theme.ts, never directly.
  theme?: string;
  temasDisponibles?: string[];
  idioma?: string;
  idiomasDisponibles?: string[];
}

// Anonymous (landing/login): system + center defaults only.
export function getPublicPreferences(): Promise<PublicPreferences> {
  return apiFetch<PublicPreferences>("/preferences/public");
}

// Authenticated: effective + the individual layers. `centroId`
// (optional) resolves the `center` layer of THAT center via X-Tenant-ID instead of the active one —
// needs no admin permission, unlike GET /preferences/center/:id.
export function getMyPreferences(centroId?: string): Promise<MyPreferences> {
  return apiFetch<MyPreferences>("/me/preferences", {
    headers: centroId ? { "X-Tenant-ID": centroId } : undefined,
  });
}

// The user's own layer (language, light/dark, start screen). PUT returns the saved config blob.
export function updateMyPreferences(config: ThemeConfig): Promise<ThemeConfig> {
  return apiFetch<ThemeConfig>("/me/preferences", {
    method: "PUT",
    body: JSON.stringify({ config }),
  });
}

// Guarda SOLO el idioma en la capa del usuario. El PUT reemplaza la capa entera, así que
// primero leemos la capa `usuario` vigente y MEZCLAMOS el idioma para no borrar el tema ni el inicio. `null` vuelve al defecto (quita la clave). El BE rechaza
// con 400 (labelKey preferencias.idiomaNoDisponible) un idioma fuera de la lista; el selector
// solo ofrece los de /auth/me, así que no debería pasar. Handoff idioma-por-usuario.
export async function setMyLanguage(idioma: string | null): Promise<ThemeConfig> {
  const prefs = await getMyPreferences();
  const usuario: ThemeConfig & { language?: unknown } = { ...(prefs.layers.user ?? {}) };
  // The raw layer stores it as `language` (api-inglés translates it that way — verified live), but
  // every PUT the FE has ever made writes `idioma`; drop the stale English key so a save never sends
  // both and leaves BE to guess which one is current.
  delete usuario.language;
  if (idioma) usuario.idioma = idioma;
  else delete usuario.idioma;
  return updateMyPreferences(usuario);
}

// Guarda SOLO el tema en la capa del usuario, sin borrar el resto (idioma, inicio). Mismo patrón que setMyLanguage: leer la capa `usuario` y MEZCLAR `tema`. Valores
// del contrato: "claro" | "oscuro"; `null` vuelve al defecto (quita la clave → se resuelve claro). Handoff
// be-el-tema-arranca-en-claro.
export async function setMyTheme(tema: string | null): Promise<ThemeConfig> {
  const prefs = await getMyPreferences();
  // PRESERVE the whole user layer (language, start screen) and merge only `tema`. The language comes
  // back as `language` and must go out as `idioma` (lib/preferences/user-layer.ts): sent back raw, the BE
  // stops reading it and the user drops to the default language.
  const usuario = userLayerForPut(prefs.layers.user as Record<string, unknown> | null) as ThemeConfig;
  if (tema) usuario.tema = tema;
  else delete usuario.tema;
  return updateMyPreferences(usuario);
}

// --- Admin layers (admin/master). GET/PUT return the layer's config blob. ---

export function getSystemPreferences(): Promise<ThemeConfig> {
  return apiFetch<ThemeConfig>("/preferences/system");
}

export function updateSystemPreferences(config: ThemeConfig): Promise<ThemeConfig> {
  return apiFetch<ThemeConfig>("/preferences/system", {
    method: "PUT",
    body: JSON.stringify({ config }),
  });
}

// A center layer holds business settings only; the BE drops any look sent to it.
export function getCentroPreferences(centroId: string): Promise<ThemeConfig> {
  return apiFetch<ThemeConfig>(`/preferences/center/${centroId}`);
}

export function updateCentroPreferences(
  centroId: string,
  config: ThemeConfig,
): Promise<ThemeConfig> {
  return apiFetch<ThemeConfig>(`/preferences/center/${centroId}`, {
    method: "PUT",
    body: JSON.stringify({ config }),
  });
}
