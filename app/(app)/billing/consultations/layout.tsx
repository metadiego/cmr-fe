import { FacturacionConTabs } from "@/components/facturacion/facturacion-con-tabs";

// Consultation billing: Invoices / Returns / Cash count, as tabs of the same division (see
// facturacion-con-tabs.tsx), each on its own path (/billing/consultations/returns, …). A consultation
// invoice is usually created from the AP board, but also from here with its own "New consultation
// invoice" button (handoff nueva-factura-de-consulta, 10-dic-2026) — FacturasListView decides by `contexto`.
export default function ConsultationBillingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FacturacionConTabs contexto="consulta" />
      {children}
    </>
  );
}
