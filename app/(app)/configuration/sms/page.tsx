"use client";

import { useTranslations } from "next-intl";

import { useCentroPantalla } from "@/hooks/use-centro-pantalla";
import { ConfigGuard } from "@/components/configuracion/config-guard";
import { CentroPantallaSelector } from "@/components/centro-pantalla-selector";
import { SmsSettingsAdmin } from "@/components/configuracion/sms-settings";
import { PageContainer, PageHeader } from "@/components/ui/page";

// Configuración → per-center SMS sender number and allowed country codes (cmr-be #841, handoff
// sms-citas-agendadas addendum). Write needs notifications.config, an explicit grant.
export default function SmsSettingsPage() {
  const t = useTranslations("smsSettings");
  const estado = useCentroPantalla("notifications.read", "notifications.config");

  return (
    <ConfigGuard permiso="notifications.read">
      <PageContainer>
        <PageHeader title={t("title")} description={t("pageHelp")} actions={<CentroPantallaSelector estado={estado} />} />
        {!estado.cargando && estado.centroActivo && (
          <SmsSettingsAdmin centerId={estado.centroActivo} canWrite={estado.puedeEscribir} />
        )}
      </PageContainer>
    </ConfigGuard>
  );
}
