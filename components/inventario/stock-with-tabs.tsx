"use client";

import { useTranslations } from "next-intl";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StockView } from "@/components/inventario/stock-view";
import { VialsView } from "@/components/inventario/vials-view";
import { LiveStockView } from "@/components/inventario/live-stock-view";
import { DailyKardexView } from "@/components/inventario/daily-kardex-view";
import { AdjustmentsView } from "@/components/inventario/adjustments-view";
import { useTabRoute } from "@/hooks/use-tab-route";
import { INVENTORY_STOCK_TABS } from "@/lib/nav/tab-routes";

// Existencias: every view of "how much is there, and why" on one screen, one tab each — book stock,
// vials, scale counts, the daily kardex and adjustments (docs/specs/inventario-consolidado.md). They
// used to be five sidebar items. Each tab is a path under /inventory/stock (lib/nav/tab-routes.ts),
// so a link opens it directly; the old routes redirect here (next.config.ts). Every tab needs
// inventario.read, the same as the screen, so none is hidden per permission. Radix mounts only the
// active panel, so a tab's requests fire only when it is opened.
export function StockWithTabs() {
  const t = useTranslations("inventoryStockTabs");
  const [tab, selectTab] = useTabRoute(INVENTORY_STOCK_TABS);

  return (
    <Tabs value={tab} onValueChange={selectTab}>
      <TabsList variant="line" className="mb-4 overflow-x-auto">
        <TabsTrigger value="stock">{t("stock")}</TabsTrigger>
        <TabsTrigger value="vials">{t("vials")}</TabsTrigger>
        <TabsTrigger value="live">{t("live")}</TabsTrigger>
        <TabsTrigger value="kardex">{t("kardex")}</TabsTrigger>
        <TabsTrigger value="adjustments">{t("adjustments")}</TabsTrigger>
      </TabsList>
      <TabsContent value="stock">
        <StockView />
      </TabsContent>
      <TabsContent value="vials">
        <VialsView />
      </TabsContent>
      <TabsContent value="live">
        <LiveStockView />
      </TabsContent>
      <TabsContent value="kardex">
        <DailyKardexView />
      </TabsContent>
      <TabsContent value="adjustments">
        <AdjustmentsView />
      </TabsContent>
    </Tabs>
  );
}
