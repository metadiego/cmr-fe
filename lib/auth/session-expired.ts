import { toast } from "sonner";

// Aviso claro de "sesión expirada" en lugar del salto MUDO al login (QA-001). Se dispara solo cuando la
// sesión está de verdad muerta (el refresh también falló). Muestra un toast legible y, tras un instante
// para que se lea, lleva al login con `?expired=1` (la pantalla de login puede resaltar el motivo).
//
// Vive fuera de React (lo llama el cliente de API), así que el idioma se lee de la cookie NEXT_LOCALE que
// pone next-intl; sin hook. Guardado con un flag de módulo para no encadenar toasts/redirecciones.
let yaDisparado = false;
let relojDesfasado = false;

const MENSAJE: Record<string, string> = {
  es: "Tu sesión expiró. Vuelve a iniciar sesión.",
  en: "Your session expired. Please sign in again.",
};

const MENSAJE_RELOJ: Record<string, string> = {
  es: "La hora de este equipo está mal configurada (fecha, hora o zona horaria). Corrígela y vuelve a iniciar sesión.",
  en: "This computer's clock is set wrong (date, time or time zone). Fix it, then sign in again.",
};

function locale(): string {
  if (typeof document === "undefined") return "es";
  const m = document.cookie.match(/(?:^|;\s*)NEXT_LOCALE=([^;]+)/);
  const l = m?.[1]?.slice(0, 2).toLowerCase();
  return l && MENSAJE[l] ? l : "es";
}

export function handleSessionExpired(): void {
  if (typeof window === "undefined" || yaDisparado) return;
  // Un reloj desfasado ya tiene su propio aviso ACCIONABLE (handleClockSkew); redirigir al login aquí
  // encima solo repite el mismo ciclo de refrescos muertos en esta misma máquina (incidente Vanesa
  // Claudio, 30-nov-2026) sin decirle qué arreglar de verdad.
  if (relojDesfasado) return;
  yaDisparado = true;
  toast.error(MENSAJE[locale()]);
  // Pequeño respiro para que el usuario lea el aviso antes de redirigir.
  window.setTimeout(() => {
    window.location.assign("/login?expired=1");
  }, 1500);
}

// Reloj local lejos del reloj del servidor (visto comparando el `iat` del JWT con Date.now(),
// lib/auth/clock-skew.ts). Mismo síntoma que una sesión muerta (refrescos que nunca cuajan) pero la
// causa real está en el equipo, no en la sesión — redirigir al login no arregla nada.
export function handleClockSkew(): void {
  if (typeof window === "undefined" || relojDesfasado) return;
  relojDesfasado = true;
  toast.error(MENSAJE_RELOJ[locale()], { duration: 20000 });
}
