"use client";

import { useTranslations } from "next-intl";

import { useCentroPantalla, type CentroPantalla } from "@/hooks/use-centro-pantalla";
import { ConfigGuard } from "@/components/configuracion/config-guard";
import { CentroPantallaSelector } from "@/components/centro-pantalla-selector";
import { TimeWindowsSection } from "@/components/configuracion/time-windows-section";
import { SpotPoolsSection } from "@/components/configuracion/spot-pools-section";
import { RecipesSection } from "@/components/configuracion/recipes-section";
import { TogetherSection } from "@/components/configuracion/together-section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page";

// Configuración → Recursos: the therapy availability setup of one center (handoff
// therapy-availability-setup-handoff.md): its spot pools, the recipe of each therapy, the «together»
// rules and the time windows of a pool. Since cmr-be Plan 4 Part 2 the recipe engine is the only one:
// the old resources list, the per-service consumption lines and the engine switch/comparison are gone
// (handoff therapy-availability-cleanup-fe.md).
export function ResourcesConfig() {
  const t = useTranslations("resources");
  const estado = useCentroPantalla("resources.read", "resources.config");
  return (
    <ConfigGuard permiso="resources.read">
      <PageHeader title={t("title")} description={t("description")} actions={<CentroPantallaSelector estado={estado} />} />
      <Tabs defaultValue="spot-pools">
        <TabsList className="mb-4 max-w-full overflow-x-auto">
          <TabsTrigger value="spot-pools">{t("tabSpotPools")}</TabsTrigger>
          <TabsTrigger value="recipes">{t("tabRecipes")}</TabsTrigger>
          <TabsTrigger value="together">{t("tabTogether")}</TabsTrigger>
          <TabsTrigger value="time-windows">{t("timeWindows.tab")}</TabsTrigger>
        </TabsList>
        <TabsContent value="spot-pools">
          <ResourcesSection estado={estado} section="spotPools" />
        </TabsContent>
        <TabsContent value="recipes">
          <ResourcesSection estado={estado} section="recipes" />
        </TabsContent>
        <TabsContent value="together">
          <ResourcesSection estado={estado} section="together" />
        </TabsContent>
        <TabsContent value="time-windows">
          <ResourcesSection estado={estado} section="timeWindows" />
        </TabsContent>
      </Tabs>
    </ConfigGuard>
  );
}

// One section of the therapy availability setup for the center picked in `estado`. The caller owns the
// center selector and the guard (this page, and the scheduling hub's «Franjas» tab).
export function ResourcesSection({
  estado,
  section,
}: {
  estado: CentroPantalla;
  section: "timeWindows" | "spotPools" | "recipes" | "together";
}) {
  const t = useTranslations("resources");
  if (estado.cargando) return null;
  if (!estado.centroActivo) return <p className="text-sm text-muted-foreground">{t("elegirCentro")}</p>;
  const setup = { centerId: estado.centroActivo, centroId: estado.fetchCentroId };
  if (section === "spotPools") return <SpotPoolsSection {...setup} canWrite={estado.puedeEscribir} />;
  if (section === "recipes") return <RecipesSection {...setup} canWrite={estado.puedeEscribir} />;
  if (section === "together") return <TogetherSection {...setup} />;
  return <TimeWindowsSection centroId={estado.fetchCentroId} centerId={estado.centroActivo} puedeEscribir={estado.puedeEscribir} />;
}
