import { redirect } from "next/navigation";

// «Saldo de servicios» moved into Facturación general as a tab (owner, 9-dec-2026); old links land there.
export default function ServiceBalanceRedirect() {
  redirect("/billing/invoices/service-balance");
}
