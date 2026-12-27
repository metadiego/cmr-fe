"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon } from "@hugeicons/core-free-icons";

import { ejecutarAccion, type Opcion, type Transicion } from "@/lib/api/tablero";
import { ApiError } from "@/lib/api/types";
import type { ColumnaEfectiva, CitaFila } from "@/lib/api/agenda-dia";
import { resolveToggle } from "@/lib/tablero/toggle-hora";
import { isEhrEnabled, getEhrReadiness, type EhrReadinessField } from "@/lib/api/ehr-integration";
import { colColor } from "@/components/agenda/tablero-dinamico";
import { toastError } from "@/lib/api/errors";
import { readAllowedActions } from "@/lib/lifecycle/allowed-actions";
import { flowRank, transitionToGroup } from "@/lib/lifecycle/board-catalogue";
import type { AppointmentKind, StagedRow } from "@/lib/lifecycle/stage-groups";
import { estadoOfGroup, type EstadoLite } from "@/lib/board/row-colour";
import { cn } from "@/lib/utils";

export type PostAccionCtx = { fila: CitaFila; accion: string; render: Record<string, unknown> | null };
export type EhrGateCtx = {
  pacienteId: string;
  faltantes: EhrReadinessField[];
  onCompleted: () => void;
  // Un paciente de seguimiento con datos faltantes NO bloquea (bloquear:false) — se le OFRECE
  // completarlos sin impedir seguir («Completar ahora» / «Seguir sin completar», handoff
  // quejas-de-mostrador-2026-10-20 §1b). Presente: `skip` repite la MISMA acción sin haber guardado
  // nada. Omitido = candado normal (cancelar no hace nada, solo cierra).
  skip?: () => void;
};

// Attending refused for lack of sessions (cmr-be #693, 422 NO_PACKAGE_TO_ATTEND): nothing was saved,
// the row stays en_terapia. Three ways out — invoice, load a legacy purchase, or (permission-gated)
// grant an exceptional package — handoff .personal/handoff-asistir-exige-sesiones.md.
export type PackageGateCtx = {
  patientId: string;
  service: string | null;
  packagesWithoutBalance: string[];
  // The row's own dose/product options (optionsSource "productos_grupo"): what "Dar disponibilidad
  // excepcional" offers as the product to grant, so it never asks the BE again for the same list.
  productOptions: Opcion[];
  onCompleted: () => void;
};

function fmtHora(v: unknown): string | null {
  if (v == null || v === "") return null;
  const s = String(v);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat("es-PR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Puerto_Rico" }).format(d);
  }
  const m = s.match(/(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : s;
}

// "Flujo de atención": los toggles PRESENTE / EN CONSULTA / ASISTIDO como chips
// conectados. Fuente de verdad = los TIMESTAMPS sellados de cada etapa (no depende
// de `fila.estado`). Marca en orden (cada etapa exige la anterior) y desmarca EN
// ORDEN (LIFO: solo la última activa). Optimista; BE valida con sus guardas.
export function FlujoAtencion({
  tablero,
  fila,
  kind,
  cols,
  transiciones,
  estados,
  centroId,
  onSaved,
  onPostAccion,
  onEhrGate,
}: {
  tablero: string;
  fila: CitaFila;
  /** The board's lifecycle kind: steps are ordered, coloured and decided by stage group. */
  kind: AppointmentKind | null;
  cols: ColumnaEfectiva[];
  transiciones: Transicion[];
  estados: EstadoLite[];
  centroId?: string;
  onSaved?: () => void;
  // El modal de post-acción ("Nueva cita" al marcar asistido) y el candado del EHR se renderizan
  // en el PADRE (no aquí), a propósito: este componente vive por FILA, y la fila que acaba de
  // avanzar (p. ej. a "atendida") puede quedar FUERA del filtro de KPI activo en el próximo refetch
  // — eso desmonta FlujoAtencion y, con él, cualquier modal que viviera en su estado local, antes de
  // que la persona pudiera usarlo ("se abre y se cierra solo"). El padre sobrevive al filtrado.
  onPostAccion: (ctx: PostAccionCtx) => void;
  onEhrGate: (ctx: EhrGateCtx) => void;
}) {
  const tRoot = useTranslations();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [opt, setOpt] = React.useState<Record<string, boolean>>({});

  const fwdSlug = (col: ColumnaEfectiva) =>
    (col.render as Record<string, unknown> | null)?.transition as string | undefined;
  const fwdOf = (col: ColumnaEfectiva) => {
    const clave = fwdSlug(col);
    return clave ? transiciones.find((t) => t.slug === clave) : undefined;
  };
  // The target group of a step (6b `toGroup`, else its old `toStatus` mapped).
  const targetOf = (col: ColumnaEfectiva) => {
    const fwd = fwdOf(col);
    return kind && fwd ? transitionToGroup(kind, fwd) : null;
  };
  // A step's colour = the colour of the board status of its target group (data: def.estados).
  const colorOf = (col: ColumnaEfectiva) =>
    (kind ? estadoOfGroup(kind, estados, targetOf(col))?.color : null) ?? colColor(col) ?? null;

  // Decisión de cada etapa vía la MISMA lógica pura y testeada que CeldaToggleHora
  // (lib/tablero/toggle-hora): una casilla solo manda SU avance o SU propio back (el reverso de su
  // etapa), y si no puede ni avanzar ni deshacer es no-op. Antes «En consulta» calculaba el back
  // desde el estado de la fila y podía deshacer «Presente» (handoff atencion-la-segunda-casilla).
  const resolved = (col: ColumnaEfectiva) =>
    resolveToggle({
      kind,
      row: fila as StagedRow,
      forwardSlug: fwdSlug(col),
      transiciones,
      optimistic: opt[col.clave],
      busy: busy === col.clave,
      // The row's allowedActions (cmr-be 4a), when it carries them: the backend's decision for this user.
      allowed: readAllowedActions(fila),
    });

  // Chain order = the care-flow order of each step's target group (not the composition order).
  const orderedCols = kind ? [...cols].sort((a, b) => flowRank(kind, targetOf(a)) - flowRank(kind, targetOf(b))) : cols;

  // Ejecuta la transición de la etapa (el trabajo real). Separado de `toggle` para poder interponer el
  // gate del EHR antes de marcar Presente y reanudar aquí tras completar los datos.
  async function runAccion(col: ColumnaEfectiva, checked: boolean, action: string) {
    setBusy(col.clave);
    setOpt((o) => ({ ...o, [col.clave]: !checked }));
    try {
      await ejecutarAccion({ boardSlug: tablero, entityId: fila.id, action }, centroId);
      onSaved?.();
      // Tras avanzar (no al desmarcar), si la columna define un postAccion,
      // abrir su modal registrado (data-driven, no hardcode).
      if (!checked) {
        const r = col.render as Record<string, unknown> | null;
        const pa = r?.postAccion as string | undefined;
        if (pa) onPostAccion({ fila, accion: pa, render: r });
      }
    } catch (err) {
      setOpt((o) => {
        const n = { ...o };
        delete n[col.clave];
        return n;
      });
      // El candado del BE es fail-CLOSED (respuesta presente-y-consulta-enforcement): si rechaza Presente
      // por faltar datos del paciente, abrimos el MISMO modal con `error.faltantes` (OJO: `faltantes`, no
      // `faltan`) en vez de solo avisar — así, aunque el pre-gate del cliente se saltara, el paciente no
      // queda presente sin completar. Al guardar, onCompleted reanuda la transición.
      if (err instanceof ApiError && err.code === "PACIENTE_DATOS_REQUERIDOS") {
        const faltantes = (err.data?.faltantes as EhrReadinessField[] | undefined) ?? [];
        if (faltantes.length && fila.pacienteId) {
          onEhrGate({
            pacienteId: String(fila.pacienteId),
            faltantes,
            onCompleted: () => void runAccion(col, false, action),
          });
          return;
        }
      }
      toastError(err, tRoot);
    } finally {
      setBusy(null);
    }
  }

  async function toggle(col: ColumnaEfectiva, checked: boolean, action: string | null) {
    if (!action) return; // no-op seguro: la etapa no puede avanzar ni deshacer
    // Gate EHR: SOLO al MARCAR la etapa cuyo destino es "presente". Si el enganche está apagado o el EHR
    // no responde, NO se bloquea (fail-open): Presente sigue funcionando como siempre.
    const pacienteId = fila.pacienteId ? String(fila.pacienteId) : "";
    if (!checked && targetOf(col) === "waiting" && pacienteId) {
      try {
        if (await isEhrEnabled(centroId, "consulta")) {
          const r = await getEhrReadiness(pacienteId, centroId, "consulta");
          if (!r.listo && r.faltantes?.length) {
            const retry = () => void runAccion(col, false, action);
            onEhrGate(
              // `bloquear` (no `nuevo`): un paciente de seguimiento no bloquea — se le OFRECE
              // completar sin impedir seguir (§1b); `skip` deja Presente avanzar igual.
              r.bloquear
                ? { pacienteId, faltantes: r.faltantes, onCompleted: retry }
                : { pacienteId, faltantes: r.faltantes, onCompleted: retry, skip: retry },
            );
            return; // bloquea, u ofrece y espera la elección — nunca sigue de una
          }
        }
      } catch {
        /* EHR/readiness caído o sin desplegar → no bloquear */
      }
    }
    await runAccion(col, checked, action);
  }

  // The step to take now, in its own colour like the therapy rows' next step; later ones stay faint.
  const next = orderedCols.find((c) => { const r = resolved(c); return !r.checked && !r.disabled; })?.clave;

  return (
    <div className="flex items-center justify-center gap-1">
      {orderedCols.map((col, i) => {
        const { checked, disabled, action } = resolved(col);
        const hora = checked ? fmtHora(fila[col.clave]) : null;
        const color = colorOf(col);
        return (
          <React.Fragment key={col.clave}>
            {i > 0 && <span className={"h-px w-4 shrink-0 " + (checked ? "bg-primary/50" : "bg-border")} aria-hidden />}
            {/* Ancho FIJO por paso: así Presente/En consulta/Asistido quedan alineados en columna entre
                filas, sin importar que un paso tenga hora sellada (más ancho) y otro esté vacío. */}
            <div className="flex w-[5.5rem] shrink-0 flex-col items-center gap-1">
              {/* El chip ES el botón: un ÚNICO destino de clic con límites propios. Antes era un <label>
                  con un Checkbox cuyo área de toque (after:-inset-x-3/-inset-y-2) se extendía a los lados
                  y arriba/abajo, solapando con el chip vecino y con la fila de al lado → el clic aterrizaba
                  en la casilla equivocada («Presente» → volver_confirmada) o en otra fila. Handoff
                  atencion-la-segunda-casilla-deshace-la-primera.
                  El indicador es un <span>, no el <Checkbox> del design system: ese componente renderiza
                  un <button> real (Radix), y un <button> dentro de este <button> es HTML inválido —
                  provocaba un error de hidratación. Aquí es puramente decorativo (sin su propio clic ni
                  teclado), así que un <span> con el mismo aspecto es lo correcto, no un atajo. */}
              <button
                type="button"
                disabled={disabled}
                onClick={() => toggle(col, checked, action)}
                title={tRoot(col.labelKey)}
                className={
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold transition-colors " +
                  (checked
                    ? "border-transparent text-primary-foreground"
                    : disabled
                      ? "cursor-not-allowed border-dashed border-muted-foreground/30 text-muted-foreground/40"
                      : "cursor-pointer border-input text-muted-foreground hover:border-primary hover:text-primary")
                }
                style={
                  checked
                    ? { backgroundColor: color ?? "var(--primary)", color: "#fff" }
                    : col.clave === next
                      ? { borderColor: color ?? "var(--primary)", color: color ?? "var(--primary)", boxShadow: `inset 0 0 0 1px ${color ?? "var(--primary)"}` }
                      : undefined
                }
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-[6px] border transition-shadow",
                    checked ? "border-white/70 bg-white/20 text-white" : col.clave === next ? "border-current" : "border-input",
                    disabled && "opacity-50",
                  )}
                >
                  {checked && <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-3.5" />}
                </span>
                {hora && <span className="font-mono">{hora}</span>}
              </button>
              <span className={cn("whitespace-nowrap text-[9px] font-semibold uppercase tracking-wide", col.clave === next ? "text-foreground" : "text-muted-foreground")}>{tRoot(col.labelKey)}</span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
