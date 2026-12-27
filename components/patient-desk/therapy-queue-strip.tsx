"use client"

import * as React from "react"

import { SectionBoundary } from "@/components/kit/section-boundary"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon } from "@hugeicons/core-free-icons"

import type { useTherapyQueue } from "@/hooks/use-therapy-queue"
import {
  callQueueSession,
  uncallQueueSession,
  type FrontdeskQueue,
} from "@/lib/api/frontdesk-queue"
import {
  queueEntryDisplayName,
  queueEntryRecord,
} from "@/lib/frontdesk/therapy-queue"
import { isOverdueInTherapy, countOverdueInTherapy } from "@/lib/frontdesk/queue-overdue"
import { onShiftState } from "@/lib/frontdesk/technicians-today"
import { fmtHora } from "@/components/frontdesk/frontdesk-board.helpers"
import { toastError } from "@/lib/api/errors"
import { cn } from "@/lib/utils"
import { getServicios, type Servicio } from "@/lib/api/servicios"
import { useResource } from "@/hooks/use-resource"
import { ServiceBoardViewer } from "@/components/frontdesk/service-board-viewer"
import { ConsultationQueueBubble } from "@/components/patient-desk/consultation-queue-bubble"
import { consultationTotal } from "@/lib/frontdesk/consultation-queue"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

interface Props {
  centerId: string | undefined
  /** The desk's ONE queue subscription (also read by the doctors dropdown), not a second fetch + SSE. */
  therapyQueue: Pick<ReturnType<typeof useTherapyQueue>, "queue" | "refresh">
  date: string
  className?: string
  // Owner, 23-nov-2026: clicking a patient's name/record in the queue brings them up in patient-desk
  // instead of just showing their place in line — "que filtre y traiga el paciente para que vaya más
  // rápido". Selecting them and adjusting the filter so the pick stays visible is patient-desk's own
  // job (it owns that state); this component only closes its own Sheet (selectAndClose below).
  onSelectPatient?: (patientId: string) => void
  /** A patient clicked in the CONSULTAS bubble (cmr-be #782): the desk shows them in its Consulta view. */
  onSelectConsultationPatient?: (patientId: string) => void
  /** The name «Consultas» clicked: switch the desk to the Consulta view. */
  onOpenConsultations?: () => void
}

function serviceName(queue: FrontdeskQueue, serviceId: string): string {
  return (
    queue.services.find((s) => s.serviceId === serviceId)?.name ?? serviceId
  )
}

// Franja de pastillas por terapia ("N en sala · M en terapia") del tablero cola-por-terapia (BE
// PR #420/#421): cada una abre un panel lateral con quién espera (orden real de llegada), quién
// está en terapia, y quién está libre para tomarla ahora. Desde el 1-dic-2026 la abre la burbuja de
// CONSULTAS (cmr-be #782), que también se ve en la vista "Consulta". Verificado en navegador real
// contra Bayamón (10-oct-2026, commit dd31008).
/** Fails alone (SectionBoundary): a bad queue entry never takes the whole patient desk down. */
export function TherapyQueueStrip(props: Props) {
  return (
    <SectionBoundary compact>
      <TherapyQueueStripInner {...props} />
    </SectionBoundary>
  )
}

function TherapyQueueStripInner({ centerId, therapyQueue, date, className, onSelectPatient, onSelectConsultationPatient, onOpenConsultations }: Props) {
  const t = useTranslations("patientDesk.queue")
  const tRoot = useTranslations()
  const { queue, refresh } = therapyQueue
  const [openServiceId, setOpenServiceId] = React.useState<string | null>(null)
  // Clic sobre el NOMBRE de la terapia (pedido del dueño, 17-nov-2026, inspirado en el legado): abre
  // el visor general (ServiceBoardViewer), aparte del clic sobre el resto de la pastilla (que sigue
  // abriendo la cola de siempre). Necesita el Servicio completo (slug), que la cola no trae.
  const serviciosRes = useResource<Servicio[]>(
    () => (centerId ? getServicios(centerId) : Promise.resolve([])),
    [centerId],
  )
  const servicios = serviciosRes.state.kind === "ok" ? serviciosRes.state.data : []
  const [viewerServiceId, setViewerServiceId] = React.useState<string | null>(null)
  const viewerServicio = servicios.find((s) => s.id === viewerServiceId) ?? null
  // sessionId → técnico elegido en el desplegable (vacío: usar el sugerido del BE).
  const [picked, setPicked] = React.useState<Record<string, string>>({})
  const [busy, setBusy] = React.useState<string | null>(null)
  // Pedido del dueño 20-nov-2026: la burbuja roja del sistema viejo, para ver de un vistazo quién
  // lleva más del tiempo estimado en terapia sin cerrarse a "asistido" (daña estadísticas y deja
  // dosis/sesiones sin descontar). Se recalcula cada minuto, no solo cuando algo cambia por SSE.
  const [nowIso, setNowIso] = React.useState(() => new Date().toISOString())
  React.useEffect(() => {
    const id = window.setInterval(() => setNowIso(new Date().toISOString()), 60000)
    return () => window.clearInterval(id)
  }, [])
  const [overdueOnly, setOverdueOnly] = React.useState(false)

  function selectAndClose(patientId: string) {
    onSelectPatient?.(patientId)
    setOpenServiceId(null)
  }

  async function handleCall(sessionId: string, technicianId?: string) {
    setBusy(sessionId)
    try {
      await callQueueSession(sessionId, technicianId, centerId)
      refresh()
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setBusy(null)
    }
  }

  async function handleUncall(sessionId: string) {
    setBusy(sessionId)
    try {
      await uncallQueueSession(sessionId, centerId)
      refresh()
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setBusy(null)
    }
  }

  if (!queue) return null
  const visible = queue.services.filter(
    (s) => s.waiting.length + s.inTherapy.length > 0
  )
  if (visible.length === 0 && consultationTotal(queue.consultation) === 0) return null
  const active =
    queue.services.find((s) => s.serviceId === openServiceId) ?? null

  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
        <ConsultationQueueBubble
          consultation={queue.consultation}
          onSelectPatient={onSelectConsultationPatient}
          onOpenConsultations={onOpenConsultations}
        />
        {visible.map((svc) => {
          const overdue = countOverdueInTherapy(svc.inTherapy, nowIso)
          return (
            // `role="button"` en un `div` (no un `<button>` anidado) a propósito: el NOMBRE y la
            // burbuja de atrasados llevan su PROPIO click target aparte del resto de la pastilla —
            // un botón real no admite otro botón adentro.
            <div
              key={svc.serviceId}
              role="button"
              tabIndex={0}
              onClick={() => {
                setOverdueOnly(false)
                setOpenServiceId(svc.serviceId)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  setOverdueOnly(false)
                  setOpenServiceId(svc.serviceId)
                }
              }}
              className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:bg-muted/60"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: svc.color ?? "var(--muted-foreground)",
                }}
              />
              <span
                className="max-w-[200px] min-w-0 truncate decoration-dotted underline-offset-2 hover:underline"
                title={t("openViewer", { service: svc.name })}
                onClick={(e) => {
                  e.stopPropagation()
                  setViewerServiceId(svc.serviceId)
                }}
              >
                {svc.name}
              </span>
              {/* A zero says nothing (owner, 26-dec-2026); `visible` guarantees at least one of the two. */}
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {[
                  svc.waiting.length > 0 ? t("pillWaiting", { n: svc.waiting.length }) : null,
                  svc.inTherapy.length > 0 ? t("pillInTherapy", { n: svc.inTherapy.length }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {overdue > 0 ? (
                <span
                  role="button"
                  tabIndex={0}
                  title={t("overdueBadge", { n: overdue })}
                  onClick={(e) => {
                    e.stopPropagation()
                    setOverdueOnly(true)
                    setOpenServiceId(svc.serviceId)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      e.stopPropagation()
                      setOverdueOnly(true)
                      setOpenServiceId(svc.serviceId)
                    }
                  }}
                  className="-mr-1 inline-flex h-4.5 shrink-0 items-center gap-1 rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-destructive-foreground tabular-nums"
                >
                  <HugeiconsIcon icon={Alert02Icon} className="size-3" />
                  {t("overdueShort", { n: overdue })}
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
      <Sheet open={!!active} onOpenChange={(o) => !o && setOpenServiceId(null)}>
        <SheetContent className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-md">
          {active ? (
            <>
              <SheetHeader>
                <SheetTitle>
                  {t("panelTitle", { service: active.name })}
                </SheetTitle>
                <SheetDescription>{t("panelDescription")}</SheetDescription>
              </SheetHeader>
              {active.waiting.length + active.inTherapy.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("empty")}</p>
              ) : null}
              {active.inTherapy.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-medium text-muted-foreground">
                      {t("sectionInTherapy")}
                    </h3>
                    {countOverdueInTherapy(active.inTherapy, nowIso) > 0 ? (
                      <Button
                        type="button"
                        variant={overdueOnly ? "destructive" : "outline"}
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => setOverdueOnly((v) => !v)}
                      >
                        {t("overdueFilterToggle", {
                          n: countOverdueInTherapy(active.inTherapy, nowIso),
                        })}
                      </Button>
                    ) : null}
                  </div>
                  <ul className="space-y-1.5">
                    {active.inTherapy
                      .filter((e) => !overdueOnly || isOverdueInTherapy(e, nowIso))
                      .map((e) => {
                        const overdueRow = isOverdueInTherapy(e, nowIso)
                        return (
                          <li
                            key={e.sessionId}
                            className={cn(
                              "flex items-center justify-between rounded-md px-3 py-2 text-sm",
                              overdueRow ? "bg-destructive/10" : "bg-muted/40",
                            )}
                          >
                            <div
                              role="button"
                              tabIndex={0}
                              title={t("openInPatientDesk")}
                              onClick={() => selectAndClose(e.patientId)}
                              onKeyDown={(ev) => {
                                if (ev.key === "Enter" || ev.key === " ") {
                                  ev.preventDefault()
                                  selectAndClose(e.patientId)
                                }
                              }}
                              className="min-w-0 cursor-pointer"
                            >
                              <div className="truncate font-medium underline decoration-dotted underline-offset-2">
                                {queueEntryDisplayName(e)}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {queueEntryRecord(e)
                                  ? `#${queueEntryRecord(e)} · `
                                  : ""}
                                {e.technicianName ?? "—"}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-0.5">
                              <span
                                className={cn(
                                  "font-mono text-xs tabular-nums",
                                  overdueRow
                                    ? "font-semibold text-destructive"
                                    : "text-muted-foreground",
                                )}
                              >
                                {t("minutesSince", { n: e.minutes })}
                              </span>
                              {e.estimatedEnd ? (
                                <span
                                  className={cn(
                                    "text-[11px]",
                                    overdueRow ? "text-destructive" : "text-muted-foreground",
                                  )}
                                  title={
                                    e.estimateSource === "history"
                                      ? t("estimatedEndHistoryTooltip")
                                      : undefined
                                  }
                                >
                                  {t("estimatedEnd", {
                                    time: fmtHora(e.estimatedEnd),
                                  })}
                                </span>
                              ) : null}
                            </div>
                          </li>
                        )
                      })}
                  </ul>
                </div>
              ) : null}
              {active.waiting.length > 0 && !overdueOnly ? (
                <div>
                  <h3 className="mb-2 text-xs font-medium text-muted-foreground">
                    {t("sectionWaiting")}
                  </h3>
                  <ul className="space-y-1.5">
                    {active.waiting.map((e, idx) => {
                      const suggestion = active.suggestions.find(
                        (s) => s.sessionId === e.sessionId
                      )
                      // Todo el personal de turno (PR #425): libres primero, luego ocupados (con su
                      // carga) — a diferencia de `free`, esto SÍ deja llamar a alguien ocupado a
                      // propósito cuando nadie está libre, que es justo el hueco que BE cerró.
                      const onShiftSorted = [...active.onShift].sort((a, b) =>
                        a.available === b.available
                          ? a.load - b.load
                          : a.available
                            ? -1
                            : 1
                      )
                      const options = suggestion
                        ? [
                            onShiftSorted.find(
                              (s) => s.staffId === suggestion.staffId
                            ) ?? {
                              staffId: suggestion.staffId,
                              name: suggestion.staffName,
                              load: 0,
                              available: true,
                            },
                            ...onShiftSorted.filter(
                              (s) => s.staffId !== suggestion.staffId
                            ),
                          ]
                        : onShiftSorted
                      const chosen = picked[e.sessionId] || options[0]?.staffId
                      return (
                        <li
                          key={e.sessionId}
                          className="rounded-md border px-3 py-2 text-sm"
                        >
                          <div className="flex items-center justify-between">
                            <div
                              role="button"
                              tabIndex={0}
                              title={t("openInPatientDesk")}
                              onClick={() => selectAndClose(e.patientId)}
                              onKeyDown={(ev) => {
                                if (ev.key === "Enter" || ev.key === " ") {
                                  ev.preventDefault()
                                  selectAndClose(e.patientId)
                                }
                              }}
                              className="min-w-0 cursor-pointer"
                            >
                              <div className="truncate font-medium underline decoration-dotted underline-offset-2">
                                {queueEntryDisplayName(e)}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {queueEntryRecord(e)
                                  ? `#${queueEntryRecord(e)} · `
                                  : ""}
                                {t("turn", { turn: e.turn })}
                                {e.busyIn
                                  ? ` · ${t("busyIn", { service: serviceName(queue, e.busyIn) })}`
                                  : ""}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                              {fmtHora(e.arrivedAt)}
                            </span>
                          </div>
                          {e.calledAt ? (
                            <div className="mt-2 flex items-center justify-between rounded-md bg-primary/5 px-2 py-1.5 text-xs">
                              <span>
                                {t("calledLabel", {
                                  technician: e.technicianName ?? "—",
                                  time: fmtHora(e.calledAt),
                                })}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2 text-xs"
                                disabled={busy === e.sessionId}
                                onClick={() => handleUncall(e.sessionId)}
                              >
                                {t("uncall")}
                              </Button>
                            </div>
                          ) : idx === 0 ? (
                            <div className="mt-2 flex items-center gap-1.5">
                              {options.length > 0 ? (
                                <Select
                                  value={chosen}
                                  onValueChange={(v) =>
                                    setPicked((p) => ({
                                      ...p,
                                      [e.sessionId]: v,
                                    }))
                                  }
                                >
                                  <SelectTrigger
                                    size="sm"
                                    className="h-7 flex-1 text-xs"
                                  >
                                    <SelectValue
                                      placeholder={t("pickTechnician")}
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {options.map((o) => (
                                      <SelectItem
                                        key={o.staffId}
                                        value={o.staffId}
                                      >
                                        <span
                                          className={
                                            !o.available
                                              ? "text-muted-foreground"
                                              : undefined
                                          }
                                        >
                                          {o.name}
                                          {onShiftState(o) === "busy"
                                            ? ` · ${t("busyLoad", { n: o.load })}`
                                            : onShiftState(o) === "notYetToday"
                                              ? ` · ${t("notYetToday")}`
                                              : ""}
                                        </span>
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : null}
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                disabled={busy === e.sessionId}
                                onClick={() => handleCall(e.sessionId, chosen)}
                              >
                                {t("call")}
                              </Button>
                            </div>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
              <div className="border-t pt-3 text-xs text-muted-foreground">
                {!active.skillsConfigured
                  ? t("skillsNotConfigured")
                  : active.free.length > 0
                    ? t("free", {
                        names: active.free.map((f) => f.name).join(", "),
                      })
                    : t("noneFree")}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
      {viewerServicio && (
        <ServiceBoardViewer
          servicio={viewerServicio}
          centro={centerId}
          fecha={date}
          open={!!viewerServicio}
          onOpenChange={(o) => !o && setViewerServiceId(null)}
        />
      )}
    </>
  )
}
