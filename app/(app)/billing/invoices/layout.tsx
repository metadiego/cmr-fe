import { BillingDeskListViewer } from "@/components/desk-lists/billing-desk-list-viewer";

// One mount point above the whole Facturación general tree — the (tabs) group (listado, cuadre,
// devoluciones, estadísticas, total), an open invoice ([id]), facturar (new) and a devolución
// (return, returns/[devId]) — so the "En lista para farmacia" viewer (cmr-be #822) shows on every one
// of them without a copy per page.
export default function InvoicesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BillingDeskListViewer />
      {children}
    </>
  );
}
