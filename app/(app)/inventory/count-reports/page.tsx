"use client";

import { useTranslations } from "next-intl";

import { CountReportsList } from "@/components/inventario/count-reports-list";
import { PageContainer, PageHeader } from "@/components/ui/page";

// Inventario › Reportes de cuadre: historial de los resúmenes de viales que las enfermeras mandan
// por correo o WhatsApp, leídos por el BE y comparados con el kardex (cmr-be #962). Solo lectura +
// navegación al detalle; la configuración por centro vive en Configuración (gate inventory.read, el
// BE responde 403 y la lista lo muestra como el resto de pantallas de Inventario).
export default function InventoryCountReportsPage() {
  const t = useTranslations("inventoryCountReports");
  return (
    <PageContainer className="w-full">
      <PageHeader title={t("title")} description={t("subtitle")} />
      <CountReportsList />
    </PageContainer>
  );
}
