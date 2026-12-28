"use client";

import { useTranslations } from "next-intl";

import { SelfCheckInSettings } from "@/components/configuracion/self-check-in-settings";
import { DeskToolbarSettings } from "@/components/configuracion/desk-toolbar-settings";
import { CompanionAreasSettings } from "@/components/configuracion/companion-areas-settings";
import { SessionNumberInvoiceSetting } from "@/components/configuracion/session-number-invoice-setting";
import { KardexMonitorsSettings } from "@/components/configuracion/kardex-monitors-settings";
import { PrintHubSettings } from "@/components/configuracion/print-hub-settings";
import type { ConfigCenter } from "@/hooks/use-config-centers";

interface Props {
  centro: ConfigCenter;
  canEdit: boolean;
}

// The business settings of ONE center, resolved by the header's active-center picker
// (hooks/use-config-centers.ts), never its own selector. With "Ambos" active in the header, one of these
// renders per operational center, side by side. No look here: the look is the whole app's
// (docs/specs/app-wide-look.md).
export function AparienciaCentroCard({ centro, canEdit }: Props) {
  const t = useTranslations("aparienciaCorporativa");
  return (
    <div className="rounded-md border p-4">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-medium">
        {centro.color && (
          <span
            aria-hidden
            className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
            style={{ backgroundColor: centro.color }}
          />
        )}
        {t("centroLabel")}: {centro.name}
      </h3>

      <SelfCheckInSettings centerId={centro.id} canEdit={canEdit} />
      <DeskToolbarSettings key={`desk-toolbar-${centro.id}`} centerId={centro.id} canEdit={canEdit} />
      <CompanionAreasSettings centerId={centro.id} canEdit={canEdit} />
      <SessionNumberInvoiceSetting key={centro.id} centerId={centro.id} canEdit={canEdit} />
      <KardexMonitorsSettings key={`kardex-${centro.id}`} centerId={centro.id} canEdit={canEdit} />
      <PrintHubSettings centerId={centro.id} centerName={centro.name} />
    </div>
  );
}
