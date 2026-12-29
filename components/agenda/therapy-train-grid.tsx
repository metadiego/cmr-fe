"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { type PatientTrain, type TrainSlot } from "@/lib/api/resources";
import { type Servicio } from "@/lib/api/servicios";
import { startHours } from "@/lib/agenda/booking/start-hours";
import { slotPickable } from "@/lib/agenda/slot-pick";
import { cn } from "@/lib/utils";
import { SlotGridSkeleton } from "@/components/agenda/therapy-day-skeleton";

// La rejilla del TREN de terapias (handoff .personal/handoff-tren-de-terapias.md): cada botón es una
// hora de ENTRADA donde cabe el tren entero (POST /resources/patient-train), no una terapia suelta.
// Partido de TherapyDayScheduler para no pasar su tope de líneas (CEILING=600, eslint.config.mjs).

const GRID = "grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5";
const TILE = "flex flex-col items-start rounded-lg border p-2 text-left transition-all";
const TILE_FITS = "border-success/40 bg-success/10 hover:bg-success/20";
const TILE_WARNS = "border-warning/50 bg-warning/15 text-warning-foreground hover:bg-warning/25";
const TILE_BLOCKED_HOUR = "border-dashed border-muted-foreground/25 bg-muted/20 text-muted-foreground/60";

export function trainLegsText(slot: TrainSlot, servById: Map<string, Servicio>, endsAtText: string): string {
  const parts: string[] = [];
  for (const leg of slot.legs) {
    const name = servById.get(leg.serviceId)?.name ?? leg.serviceId;
    if (leg.parallel && parts.length) parts[parts.length - 1] += ` + ${name}`;
    else parts.push(`${leg.start} ${name}`);
  }
  if (endsAtText) parts.push(endsAtText);
  return parts.join(" · ");
}

export function TherapyTrainGrid({
  train,
  loading,
  error,
  time,
  onPick,
  onDrop,
  blinkEnabled,
  servById,
  poolNameById,
  dragHint,
}: {
  train: PatientTrain | null;
  loading: boolean;
  error: string | null;
  time: string;
  onPick: (time: string) => void;
  onDrop: (serviceId: string, time: string) => void;
  blinkEnabled: boolean;
  servById: Map<string, Servicio>;
  /** Spot pool names by id, to name the pool a slot that does not fit is blocked by. */
  poolNameById: Map<string, string>;
  dragHint: React.ReactNode;
}) {
  const t = useTranslations("therapyPlanner");
  const tRoot = useTranslations();
  const [dragOver, setDragOver] = React.useState<string | null>(null);
  const [opened, setOpened] = React.useState<string | null>(null);

  // Con un servicio de varias líneas (BE PR #518, NPT: técnico Y enfermera), el `resourceId` dice cuál
  // de las dos bloquea. Las dos formas combinadas: «Sin personal — Enfermería (NPT)».
  // BE #547: `reasonKeys` trae TODOS los motivos de la hora (antes solo el primero en `reasonKey`).
  function reason(sl: TrainSlot): string {
    const keys = sl.reasonKeys?.length ? sl.reasonKeys : sl.reasonKey ? [sl.reasonKey] : [];
    const base = keys.map((k) => (tRoot.has(k) ? tRoot(k) : k)).join(" · ");
    const service = sl.serviceId ? servById.get(sl.serviceId)?.name : null;
    const resource = sl.resourceId ? poolNameById.get(sl.resourceId) : null;
    if (service && resource) return `${t("trainBlockedBy", { reason: base, service })} (${resource})`;
    if (service) return t("trainBlockedBy", { reason: base, service });
    if (resource) return t("blockedByResource", { reason: base, resource });
    return base;
  }

  if (loading) return <SlotGridSkeleton hint={dragHint} />;
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!train) return null;

  // Entry times every few minutes: the hours first, and the times of the one that is open.
  const hours = startHours(train.slots);
  const openHour = opened ?? hours?.find((h) => h.starts.some((s) => s.time === time))?.hour ?? null;
  const openStarts = hours?.find((h) => h.hour === openHour)?.starts;

  const tile = (sl: TrainSlot) => {
    const active = time === sl.time;
    const over = dragOver === sl.time;
    const endsAtText = sl.fits ? t("trainEndsAt", { time: sl.endsAt }) : "";
    const pick = slotPickable(sl); // BE's `selectable` decides; only a blocking rule disables (lib/agenda/slot-pick.ts)
    return (
      <button
        key={sl.time}
        type="button"
        disabled={!pick}
        title={sl.fits ? trainLegsText(sl, servById, endsAtText) : reason(sl)}
        onClick={() => pick && onPick(sl.time)}
        onDragOver={(e) => {
          if (pick) {
            e.preventDefault();
            setDragOver(sl.time);
          }
        }}
        onDragLeave={() => setDragOver((d) => (d === sl.time ? null : d))}
        onDrop={(e) => {
          if (!pick) return;
          e.preventDefault();
          const id = e.dataTransfer.getData("text/plain");
          setDragOver(null);
          onDrop(id, sl.time);
        }}
        className={cn(
          TILE,
          active
            ? "border-primary bg-primary text-primary-foreground shadow-md"
            : sl.fits
              ? cn(TILE_FITS, blinkEnabled && "animate-pulse hover:animate-none")
              : pick
                ? TILE_WARNS
                : "cursor-not-allowed border-dashed border-muted-foreground/25 bg-muted/20 text-muted-foreground/40",
          over && "scale-105 ring-2 ring-success",
        )}
      >
        <span className="font-mono text-sm font-semibold tabular-nums">{sl.time}</span>
        <span className={cn("mt-1 line-clamp-2 text-[10px]", active ? "opacity-90" : "opacity-70")}>
          {sl.fits ? endsAtText : reason(sl)}
        </span>
      </button>
    );
  };

  const hourTile = (hour: string, starts: TrainSlot[]) => {
    const fitting = starts.filter((s) => s.fits).length;
    const pick = starts.some(slotPickable);
    const isOpen = hour === openHour;
    return (
      <button
        key={hour}
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpened(isOpen ? "" : hour)}
        // A therapy dragged over an hour opens it, to be dropped on one of its times.
        onDragEnter={() => setOpened(hour)}
        className={cn(
          TILE,
          fitting > 0 ? TILE_FITS : pick ? TILE_WARNS : TILE_BLOCKED_HOUR,
          isOpen && "ring-2 ring-primary",
        )}
      >
        <span className="font-mono text-sm font-semibold tabular-nums">{hour}:00</span>
        <span className="mt-1 line-clamp-2 text-[10px] opacity-70">
          {fitting > 0 ? t("startsThatFit", { n: fitting }) : reason(starts[0])}
        </span>
      </button>
    );
  };

  return (
    <>
      {dragHint}
      {hours && <div className={GRID}>{hours.map((h) => hourTile(h.hour, h.starts))}</div>}
      {(!hours || openStarts) && (
        <div className={cn(GRID, hours && "mt-2 rounded-lg border p-2")}>{(openStarts ?? train.slots).map(tile)}</div>
      )}
    </>
  );
}
