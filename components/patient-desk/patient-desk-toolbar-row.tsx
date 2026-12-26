"use client"

import type { CitaFila } from "@/lib/api/agenda-dia"
import type { QueueConsultationEntry } from "@/lib/api/frontdesk-queue"
import type { DeskListView } from "@/hooks/use-desk-lists-today"
import { UbicacionEnVivoWidget as LiveLocationWidget } from "@/components/frontdesk/ubicacion-en-vivo-widget"
import { MedicosLibresWidget } from "@/components/frontdesk/medicos-libres-widget"
import { NurseStatusButton } from "@/components/frontdesk/nurse-status-button"
import { TechnicianStatusButton } from "@/components/frontdesk/technician-status-button"
import { SelfCheckInQrButton } from "@/components/self-check-in/self-check-in-qr-button"
import { DeskListBubble } from "@/components/desk-lists/desk-list-bubble"
import { NoInvoiceChip } from "@/components/patient-desk/no-invoice-chip"
import { BookMenu, type BookPatient } from "@/components/patient-desk/book-menu"
import { SectionBoundary } from "@/components/kit/section-boundary"

// The right-hand icon row of the patient-desk toolbar, pulled out of patient-desk.tsx (which was
// about to clear its 600-line CEILING) to make room for the per-center visibility wiring (cmr-be
// #943, handoff-desk-toolbar-visibility.md) — each element gated on its own `*Visible` flag from
// usePatientDeskToolbar. Self check-in keeps its OWN visibility flag (useSelfCheckInEnabled, fails
// closed) rather than the toolbar registry's, as it already did before this split.
export function PatientDeskToolbarRow({
  centerId,
  centerName,
  serviceName,
  consultationRows,
  date,
  inConsultation,
  onSelectConsultationPatient,
  onDataRefresh,
  liveLocationVisible,
  freeDoctorsVisible,
  nurseStatusVisible,
  technicianStatusVisible,
  selfCheckInEnabled,
  selfCheckInCount,
  onToggleSelfCheckInFilter,
  deskListsVisible,
  deskLists,
  deskListFilter,
  onToggleDeskList,
  onDeskListsRefresh,
  noInvoiceChipVisible,
  noInvoiceCount,
  noInvoiceFilter,
  onToggleNoInvoiceFilter,
  bookMenuVisible,
  bookPatient,
  onBookService,
  onBookConsultation,
}: {
  centerId: string | undefined
  centerName: string
  serviceName: (slug: string) => string | undefined
  consultationRows: CitaFila[]
  date: string
  inConsultation?: QueueConsultationEntry[]
  onSelectConsultationPatient: (patientId: string) => void
  onDataRefresh: () => void
  liveLocationVisible: boolean
  freeDoctorsVisible: boolean
  nurseStatusVisible: boolean
  technicianStatusVisible: boolean
  selfCheckInEnabled: boolean
  selfCheckInCount: number
  onToggleSelfCheckInFilter: () => void
  deskListsVisible: boolean
  deskLists: DeskListView[]
  deskListFilter: string | null
  onToggleDeskList: (slug: string) => void
  onDeskListsRefresh: () => void
  noInvoiceChipVisible: boolean
  noInvoiceCount: number
  noInvoiceFilter: boolean
  onToggleNoInvoiceFilter: () => void
  bookMenuVisible: boolean
  bookPatient: BookPatient | null
  onBookService: (patient: BookPatient | null) => void
  onBookConsultation: (patient: BookPatient | null) => void
}) {
  return (
    <SectionBoundary compact>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {liveLocationVisible && (
          <LiveLocationWidget
            centroId={centerId}
            nombreServicio={serviceName}
            iconOnly
          />
        )}
        {freeDoctorsVisible && (
          <MedicosLibresWidget
            rows={consultationRows}
            date={date}
            centroId={centerId}
            centroNombre={centerName}
            inConsultation={inConsultation}
            onSelectPatient={onSelectConsultationPatient}
            iconOnly
          />
        )}
        {nurseStatusVisible && (
          <NurseStatusButton
            centro={centerId}
            fecha={date}
            onChanged={onDataRefresh}
          />
        )}
        {technicianStatusVisible && (
          <TechnicianStatusButton centro={centerId} fecha={date} />
        )}
        {selfCheckInEnabled && (
          <SelfCheckInQrButton
            centerId={centerId}
            centerName={centerName}
            count={selfCheckInCount}
            onBadgeClick={onToggleSelfCheckInFilter}
          />
        )}
        {deskListsVisible &&
          deskLists.map((l) => (
            <DeskListBubble
              key={l.slug}
              list={l}
              active={deskListFilter === l.slug}
              onToggle={() => onToggleDeskList(l.slug)}
            />
          ))}
        {noInvoiceChipVisible && (
          <NoInvoiceChip
            count={noInvoiceCount}
            active={noInvoiceFilter}
            onToggle={onToggleNoInvoiceFilter}
          />
        )}
        {/* «Citar» is the same menu in every tab, so the toolbar does not change; in Servicios a
          filtered service is preselected. Self-contained: also owns cmr-be #805's desk-list
          booking entries (data-driven, empty when the center has nothing bookable). */}
        {bookMenuVisible && (
          <BookMenu
            center={centerId}
            date={date}
            patient={bookPatient}
            onBookService={onBookService}
            onBookConsultation={onBookConsultation}
            onBooked={onDeskListsRefresh}
          />
        )}
      </div>
    </SectionBoundary>
  )
}
