"use client"

import * as React from "react"
import { PatientDayChangesButton } from "@/components/change-log/patient-day-changes-button"
import { useTranslations } from "next-intl"
import Link from "next/link"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  Calendar03Icon,
  PencilEdit02Icon,
  Tick02Icon,
  Undo02Icon,
} from "@hugeicons/core-free-icons"

import {
  pendingArrivals,
  pillPresentAt,
  patientSections,
  visibleSections,
  serviceCancelledOnly,
  serviceConcluded,
  type PatientDay,
  type PatientKind,
} from "@/lib/frontdesk/patient-day"
import { FilteredSectionsHint } from "@/components/patient-desk/filtered-sections-hint"
import type { PatientDayData } from "@/hooks/use-patient-day"
import { undoPresentPatient } from "@/lib/api/frontdesk-queue"
import { checkInVisit } from "@/lib/api/visits"
import { ejecutarAccion } from "@/lib/api/tablero"
import { asignarRecord, getPaciente, type Paciente } from "@/lib/api/pacientes"
import { fmtHora } from "@/components/frontdesk/frontdesk-board.helpers"
import { toastError } from "@/lib/api/errors"
import { ServiceSessionsTable } from "@/components/patient-desk/service-sessions-table"
import { DeskListCheckboxes } from "@/components/desk-lists/desk-list-checkboxes"
import type { DeskListView } from "@/hooks/use-desk-lists-today"
import { ConsultationRows } from "@/components/patient-desk/consultation-rows"
import { EhrGateHost, EhrReadinessModal } from "@/components/tablero/ehr-readiness-modal"
import type { EhrGateCtx, PackageGateCtx } from "@/components/tablero/flujo-atencion"
import { PackageGateHost } from "@/components/frontdesk/package-gate-dialog"
import type { EhrReadinessField } from "@/lib/api/ehr-integration"
import { PacienteFormSheet as PatientFormSheet } from "@/components/clientes/paciente-form-sheet"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/kit/confirm-host"
import { PriorityFlagsBadges } from "@/components/clientes/priority-flags-badges"
import { PatientSmsButton } from "@/components/patient-desk/patient-sms-button"
import { PatientVisitorNoticeById } from "@/components/clientes/patient-visitor-notice"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CONSULTATION_BOARD } from "@/lib/frontdesk/consultation-board"
import { BEFORE_ARRIVAL, groupIn } from "@/lib/lifecycle/stage-groups"
import { undoPresentConsultAction } from "@/lib/lifecycle/board-action-rules"

export type ScheduleRequest = {
  pacienteId: string
  pacienteNombre?: string
  servicioId?: string
}

// Consultation groups where marking present still applies: booked or confirmed (before arrival). Not
// waiting itself (already here), nothing further on (triage, in consultation, done) and nothing final
// (no-show, cancelled or not served, rescheduled): never reopen something that moved on.
const CONSULT_PENDING_GROUPS = BEFORE_ARRIVAL.medical

// Everything a patient has today: each service with its own columns and the consultation, editable in
// place with the same cells and flow as the frontdesk board.
export function PatientDetail({
  patient,
  data,
  kind = "all",
  serviceFilter = null,
  date,
  centerId,
  showBook,
  onSchedule,
  onScheduleConsultation,
  onFlagsChange,
  deskLists = [],
  onDeskListsChanged,
}: {
  patient: PatientDay
  data: PatientDayData
  kind?: PatientKind
  serviceFilter?: string | null
  date: string
  centerId: string | undefined
  /** Own «Citar», only where the center hides the toolbar's (book-menu.tsx), which already follows this patient. */
  showBook: boolean
  onSchedule: (r: ScheduleRequest) => void
  onScheduleConsultation: (r: ScheduleRequest) => void
  onFlagsChange?: () => void
  /** cmr-be #804: active desk lists, for the header's checkbox row. */
  deskLists?: DeskListView[]
  onDeskListsChanged?: () => void
}) {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  const consultLabel = data.consultationTab
    ? tRoot.has(data.consultationTab.labelKey)
      ? tRoot(data.consultationTab.labelKey)
      : data.consultationTab.name
    : t("consultation")
  const [presenceBusy, setPresenceBusy] = React.useState(false)
  // Always the green «Presente ↺», gated on THIS view's own entity — services by its sessions,
  // consultation by its cita (handoff presente-verde-aunque-no-se-pueda-deshacer, 01-dic-2026,
  // reverting e39a726a's further "only if undoable" narrowing per the owner's own correction). Never
  // `patient.presentAt`: that is the list's cross-entity "who's in the building" signal (#103390's bug).
  const pillAt = pillPresentAt(kind, patient)
  // Board's service filter → only that therapy, «ver todas» opens the rest (resets per patient: keyed by parent).
  const [showAll, setShowAll] = React.useState(false)
  const shown = visibleSections(patientSections(patient), kind === "services" ? serviceFilter : null, showAll)
  const filteredName = patient.services.find((x) => x.serviceId === serviceFilter)?.name ?? ""
  // The consultation refused Presente for missing patient data: the same modal as the consultation
  // board asks for them, then retries the WHOLE check-in (owner, 14-oct-2026; handoff-presente-
  // paciente-nuevo-pide-datos, 27-nov-2026). Services are never held by this.
  const [dataGate, setDataGate] = React.useState<EhrReadinessField[] | null>(null)
  // Gate per-row de un servicio (p. ej. al avanzar el flujo de una sesión puntual, NO el "Presente"
  // masivo de arriba, que para servicios nunca bloquea por diseño — ver el comentario anterior). Vive
  // aquí, no en ServiceSessionsTable/FilaSesion, porque la fila puede desmontarse a mitad de la acción
  // (la sesión sale del tablero al refrescar) y este panel del paciente sí es estable mientras se ve.
  const [serviceEhrGate, setServiceEhrGate] = React.useState<EhrGateCtx | null>(null)
  // NO_PACKAGE_TO_ATTEND (cmr-be #693): same reasoning as serviceEhrGate above — lives in this stable
  // panel, not in the row that can unmount mid-action.
  const [packageGate, setPackageGate] = React.useState<PackageGateCtx | null>(null)

  // Récord: "Generar #" asigna el siguiente de la secuencia del centro (mismo botón/endpoint que
  // nueva-cita-modal.tsx cuando el paciente llega sin uno). El lápiz abre el MISMO formulario de
  // edición que la ficha del paciente (con su verificación de duplicados en vivo) en vez de un campo
  // de texto aparte aquí — un solo lugar que valida y guarda el récord, no dos. 13-oct-2026.
  const [recordBusy, setRecordBusy] = React.useState(false)
  const [editingPatient, setEditingPatient] = React.useState<Paciente | null>(
    null
  )
  async function handleGenerateRecord() {
    setRecordBusy(true)
    try {
      await asignarRecord(patient.patientId, centerId)
      data.refresh()
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setRecordBusy(false)
    }
  }
  async function handleOpenEdit() {
    setRecordBusy(true)
    try {
      // Carga completa ANTES de abrir: PacienteFormSheet decide crear-vs-editar por si `paciente` es
      // null (isEdit = !!paciente) — abrirlo de una con null crearía un paciente DUPLICADO en vez de
      // editar este.
      setEditingPatient(await getPaciente(patient.patientId, centerId))
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setRecordBusy(false)
    }
  }

  // UNA llegada por paciente al día, no por terapia: consulta Y terapias a la vez, por el MISMO
  // endpoint (`POST /visits/check-in`, handoff-presente-paciente-nuevo-pide-datos, 27-nov-2026) — el
  // dueño no quiere marcar presente dos veces al mismo paciente por tener servicio Y consulta el
  // mismo día (caso real, record 15612, 13-oct-2026). Antes la consulta se marcaba aparte con
  // `ejecutarAccion`/board `atencion`, y un paciente CON SOLO una consulta nueva nunca disparaba el
  // candado de datos porque la llamada de terapias (`/frontdesk/patients/:id/present`) respondía
  // `{marked:[],failed:[]}` sin tocar la consulta (caso real: Caguas, "Paciente Nuevo"). `failed[]`
  // llega con HTTP 200 — nunca lanza — así que cada fila se lee, nunca se atrapa como error.
  async function handlePresent() {
    if (!centerId) return
    // Consulta view: the button speaks only of the consultation — never marks the therapies.
    const pendingConsultIds = patient.consultationIds.filter((_, i) =>
      groupIn("medical", patient.consultationGroups[i], CONSULT_PENDING_GROUPS)
    )
    if (kind === "consultation" && pendingConsultIds.length === 0) return
    setPresenceBusy(true)
    try {
      const res = await checkInVisit(patient.patientId, centerId, {
        date,
        appointmentIds: kind === "consultation" ? pendingConsultIds : undefined,
      })
      const dataFailure = res.failed.find((f) => f.code === "PACIENTE_DATOS_REQUERIDOS")
      const otherWarnings = res.failed
        .filter((f) => f !== dataFailure)
        .map((f) => (f.labelKey && tRoot.has(f.labelKey) ? tRoot(f.labelKey) : (f.message ?? f.code)))
      if (otherWarnings.length > 0) toast.warning(otherWarnings.join(" · "))
      // The BE refuses for missing patient data (fail-closed): the SAME modal as the consultation
      // board asks for them, then retries this whole check-in on save (owner, 14-oct-2026).
      if (dataFailure) setDataGate((dataFailure.missingFields as EhrReadinessField[] | undefined) ?? [])
      data.refresh()
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setPresenceBusy(false)
    }
  }

  // One click on the pill or the «pendientes» button used to act at once, and both are easy to hit by
  // accident (owner, 27-nov-2026): each now asks first.
  const confirm = useConfirm()
  async function confirmUndoPresent() {
    const ok = await confirm({
      title: t("undoPresentConfirmTitle"),
      description: t("undoPresentConfirmBody"),
      confirmLabel: t("undoPresent"),
      destructive: true,
    })
    if (ok) await handleUndoPresent()
  }
  async function confirmPendingPresent(n: number) {
    const ok = await confirm({
      title: t("markPendingConfirmTitle", { n }),
      description: t("markPendingConfirmBody"),
      confirmLabel: t("markPendingConfirmAction"),
    })
    if (ok) await handlePresent()
  }

  async function handleUndoPresent() {
    setPresenceBusy(true)
    try {
      let didSomething = false
      // Consulta view: undo only the consultation's arrival; the therapies keep theirs.
      if (kind !== "consultation") {
        await undoPresentPatient(patient.patientId, centerId)
        didSomething = true
      }
      // Symmetric: only the consultation the present above could have marked — `waiting` or `triage`
      // (vitals nurse already notified), never one that moved on to in consultation / done on its
      // own. undoPresentConsultAction (lib/lifecycle/board-action-rules.ts) is the ONE place every
      // screen computes this from, so a triage consultation is never silently skipped again (handoff
      // quitar-presente-consulta-en-triage, 30-nov-2026 — Promise.allSettled used to swallow the
      // filtered-out, mute-click case with no toast at all).
      const consultActions = patient.consultationIds
        .map((id, i) => ({ id, action: undoPresentConsultAction(patient.consultationGroups[i]) }))
        .filter((x): x is { id: string; action: "volver_confirmada" | "quitar_presente_conservar_vitales" } => x.action !== null)
      if (consultActions.length > 0) {
        didSomething = true
        const results = await Promise.allSettled(
          consultActions.map((x) =>
            ejecutarAccion({ boardSlug: CONSULTATION_BOARD, entityId: x.id, action: x.action }, centerId)
          )
        )
        for (const r of results) if (r.status === "rejected") toastError(r.reason, tRoot)
      }
      if (!didSomething) toast.message(t("undoPresentNothing"))
      data.refresh()
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setPresenceBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PatientVisitorNoticeById patientId={patient.patientId} centerId={centerId} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Takes the room there is and wraps inside, so a long name never drops the buttons to a line of their own. */}
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-2">
            {/* El nombre ABRE la ficha igual que el botón "Ficha": al volver (flecha de la ficha,
                router.back()), Next restaura este mismo patient-desk tal cual estaba — fecha, filtro,
                búsqueda y paciente elegido — porque la navegación es del lado del cliente (Link), no
                recarga la página (13-oct-2026). */}
            <h2 className="truncate text-lg font-semibold">
              <Link
                href={`/patients/${patient.patientId}`}
                className="hover:underline"
              >
                {patient.name || "—"}
              </Link>
            </h2>
            {/* Presence sits beside the name: the state first, the record and its toggles below (owner,
                26-dic-2026); compact h-6 controls so the header stays two lines. */}
            <div className="flex flex-wrap items-center gap-1">
          {/* Un único botón para servicios Y consulta, indistinto de cuál tenga el paciente (13-oct-2026):
              antes solo aparecía con servicios, dejando a quien SOLO tiene consulta sin forma de llegar
              aquí salvo por su propia fila — justo la fila que acabamos de ocultar. */}
          {(patient.services.length > 0 ||
            patient.consultationIds.length > 0) &&
            (pillAt ? (
              // Present = the word and the time in strong green, as the staff are used to (owner, 14-oct-2026).
              // Not the `success` token: it is a pale tint (oklch 0.95) that barely showed. Only the STATE
              // is green; its actions sit beside it as ordinary quiet buttons (a yellow button inside the
              // green bar made the header loud and read as two states).
              <div className="flex items-center gap-1">
                {/* The pill IS the undo (owner, 27-nov-2026): a small undo arrow says it is clickable; on
                    hover it turns red and reads «Deshacer». Both labels share one grid cell so the
                    pill keeps its width when they swap. */}
                <button
                  type="button"
                  disabled={presenceBusy}
                  onClick={confirmUndoPresent}
                  title={t("undoPresent")}
                  aria-label={`${t("presentAt", { time: fmtHora(pillAt) })} · ${t("undoPresent")}`}
                  className="group inline-flex h-6 items-center gap-1 rounded-full bg-emerald-600 px-2 text-[11px] font-semibold text-white tabular-nums transition-colors hover:bg-destructive focus-visible:bg-destructive focus-visible:outline-none disabled:opacity-60"
                >
                  <span className="grid">
                    <span className="col-start-1 row-start-1 inline-flex items-center gap-1 group-hover:invisible group-focus-visible:invisible">
                      <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                      {t("presentAt", { time: fmtHora(pillAt) })}
                    </span>
                    <span className="invisible col-start-1 row-start-1 inline-flex items-center justify-center gap-1 group-hover:visible group-focus-visible:visible">
                      {t("undoPresent")}
                    </span>
                  </span>
                  <HugeiconsIcon icon={Undo02Icon} className="size-3 opacity-80" />
                </button>
                {/* Already present, but a therapy/consultation is still waiting: mark those too. */}
                {kind !== "consultation" && pendingArrivals(patient) > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    disabled={presenceBusy}
                    onClick={() => confirmPendingPresent(pendingArrivals(patient))}
                  >
                    {t("markPendingPresent", { n: pendingArrivals(patient) })}
                  </Button>
                )}
              </div>
            ) : (
              // NOT present yet: an action, so it must not look like the green «Presente 10:47» state
              // (owner, 04-nov-2026: "no sé si dice marcar como presente o es que ya está presente").
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px] border-dashed border-muted-foreground text-muted-foreground hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                title={t("markPresentHint")}
                disabled={presenceBusy}
                onClick={handlePresent}
              >
                {t("markPresent")}
              </Button>
            ))}
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
            {patient.record ? (
              <span>
                {t("record")} #{patient.record}
              </span>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 text-xs"
                disabled={recordBusy}
                onClick={handleGenerateRecord}
              >
                {tRoot("nuevaCita.generateRecord")}
              </Button>
            )}
            <button
              type="button"
              disabled={recordBusy}
              onClick={handleOpenEdit}
              title={tRoot("patients.form.editTitle")}
              className="rounded p-0.5 text-muted-foreground/70 hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <HugeiconsIcon icon={PencilEdit02Icon} className="size-3.5" />
            </button>
            {patient.earliestTime
              ? `· ${t("firstAt", { time: patient.earliestTime })}`
              : ""}
            <span className="ml-1 inline-flex flex-wrap items-center gap-1.5 text-foreground">
              {/* The flags themselves (oxygen, wheelchair…) show in the list; here is only the menu that sets them. */}
              <PriorityFlagsBadges
                patientId={patient.patientId}
                centroId={centerId}
                showBadges={false}
                onChange={onFlagsChange}
              />
              {deskLists.length > 0 && (
                <DeskListCheckboxes patientId={patient.patientId} centerId={centerId} lists={deskLists} onChanged={onDeskListsChanged ?? (() => {})} />
              )}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <PatientSmsButton patientId={patient.patientId} centerId={centerId} />
          <PatientDayChangesButton patientId={patient.patientId} date={date} centerId={centerId} patientName={patient.name} onUndone={data.refresh} />
          {/* «Citar» aquí sigue al mismo paciente, no al toggle de arriba (10-13-oct-2026): si SOLO
              tiene servicio va directo al cupo del servicio, si SOLO tiene consulta a agregar
              consulta, y si tiene AMBOS se pregunta — igual que el «Citar» del toolbar, pero
              decidido por lo que este paciente realmente tiene hoy, no por el filtro Todos/
              Servicios/Consulta que esté activo en pantalla (antes SIEMPRE abría el de servicio,
              aun en un paciente solo-consulta). */}
          {!showBook ? null : patient.services.length > 0 && patient.consultationIds.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  <HugeiconsIcon icon={Calendar03Icon} className="size-4" />
                  {t("book")}
                  <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() =>
                    onSchedule({
                      pacienteId: patient.patientId,
                      pacienteNombre: patient.name,
                    })
                  }
                >
                  {t("bookService")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    onScheduleConsultation({
                      pacienteId: patient.patientId,
                      pacienteNombre: patient.name,
                    })
                  }
                >
                  {t("bookConsultation")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                patient.consultationIds.length > 0
                  ? onScheduleConsultation({
                      pacienteId: patient.patientId,
                      pacienteNombre: patient.name,
                    })
                  : onSchedule({
                      pacienteId: patient.patientId,
                      pacienteNombre: patient.name,
                    })
              }
            >
              <HugeiconsIcon icon={Calendar03Icon} className="size-4" />
              {t(
                patient.consultationIds.length > 0
                  ? "bookConsultation"
                  : "bookService"
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Sections in one order (lib: patientSections), narrowed to the board's service filter (visibleSections). */}
      {shown.hidden > 0 || showAll ? <FilteredSectionsHint serviceName={filteredName} hidden={shown.hidden} showAll={showAll} onToggle={() => setShowAll((v) => !v)} /> : null}
      {shown.sections.map((x) =>
        x.kind === "service"
          ? kind !== "consultation" && (
              <ServiceSessionsTable
                key={x.service.serviceId}
                slug={x.service.slug}
                name={x.service.name}
                color={x.service.color}
                concluded={serviceConcluded(x.service)}
                cancelledOnly={serviceCancelledOnly(x.service)}
                service={data.servicesById.get(x.service.serviceId)}
                servicesById={data.servicesById}
                board={data.boardsBySlug[x.service.slug]}
                definition={data.serviceDefinition}
                sessionsById={data.sessionsById}
                sessionIds={x.service.sessionIds}
                date={date}
                centerId={centerId}
                onChanged={data.refresh}
                onSchedule={(ctx) =>
                  onSchedule({
                    ...ctx,
                    servicioId: ctx.servicioId ?? x.service.serviceId,
                  })
                }
                onEhrGate={setServiceEhrGate}
                onPackageGate={setPackageGate}
              />
            )
          : kind !== "services" &&
            data.consultations && (
              <ConsultationRows
                key="consultation"
                board={data.consultations}
                definition={data.consultationDefinition}
                rowIds={patient.consultationIds}
                color={data.consultationTab?.color ?? null}
                label={consultLabel}
                centerId={centerId}
                onChanged={data.refresh}
              />
            )
      )}

      {dataGate && (
        <EhrReadinessModal
          pacienteId={patient.patientId}
          faltantes={dataGate}
          centroId={centerId}
          onCancel={() => setDataGate(null)}
          onCompleted={() => {
            setDataGate(null)
            void handlePresent()
          }}
        />
      )}

      <EhrGateHost
        gate={serviceEhrGate}
        centroId={centerId}
        onClose={() => setServiceEhrGate(null)}
      />

      <PackageGateHost
        gate={packageGate}
        patient={patient}
        centerId={centerId}
        onClose={() => setPackageGate(null)}
      />

      {editingPatient && (
        // Montado SOLO una vez que `editingPatient` ya tiene el paciente completo: si este Sheet
        // viviera siempre montado con `paciente=null` al inicio, su formulario sembraría sus campos
        // vacíos en ese primer montaje y nunca los re-sembraría al llegar los datos reales —
        // encontrado en vivo 13-oct-2026 (abría "Editar paciente" pero con todo en blanco).
        <PatientFormSheet
          open
          paciente={editingPatient}
          onOpenChange={(o) => !o && setEditingPatient(null)}
          onSaved={() => {
            setEditingPatient(null)
            data.refresh()
          }}
        />
      )}
    </div>
  )
}
