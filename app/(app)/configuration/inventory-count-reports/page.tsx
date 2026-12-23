"use client";

import { useTranslations } from "next-intl";

import { useCentroPantalla } from "@/hooks/use-centro-pantalla";
import { ConfigGuard } from "@/components/configuracion/config-guard";
import { CentroPantallaSelector } from "@/components/centro-pantalla-selector";
import { InventoryCountReportsSettings } from "@/components/configuracion/inventory-count-reports-settings";
import { PageContainer, PageHeader } from "@/components/ui/page";

// Configuración → Inventario → reportes de cuadre (cmr-be #962): quién puede mandar el resumen
// nocturno de viales y cómo lo lee el BE, por centro.
export default function InventoryCountReportsSettingsPage() {
  const t = useTranslations("inventoryCountReportsSettings");
  const estado = useCentroPantalla("inventory.read", "inventory.count_report.settings");
  return (
    <ConfigGuard permiso="inventory.read">
      <PageContainer>
        <PageHeader title={t("title")} description={t("pageHelp")} actions={<CentroPantallaSelector estado={estado} />} />
        {!estado.cargando && estado.centroActivo && (
          <InventoryCountReportsSettings centerId={estado.centroActivo} canEdit={estado.puedeEscribir} />
        )}
      </PageContainer>
    </ConfigGuard>
  );
}
