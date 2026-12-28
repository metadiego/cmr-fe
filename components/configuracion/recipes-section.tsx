"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { listRecipes, listSpotPools, type RecipeNeed, type RecipeView, type RecipeWarning, type SpotPool } from "@/lib/api/availability-model";
import { getFunctions, type CatalogFunction } from "@/lib/api/functions";
import { listPersonalAll, type PersonalEnAlcance } from "@/lib/api/personal";
import { getServicios, type Servicio } from "@/lib/api/servicios";
import { functionLabel } from "@/lib/personal/functions";
import { useResource } from "@/hooks/use-resource";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { RecipeSheet } from "@/components/configuracion/recipe-sheet";
import { staffName } from "@/components/configuracion/recipe-need-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/kit/search-input";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// «Recipes» tab (handoff therapy-availability-setup-handoff.md §1.1, §1.2, §2.2): one row per active
// therapy of the center picked on screen: how long, which spot pool, who attends, and the BE's warnings
// inline (they never block a save). «Undecided» (and no recipe yet) is flagged and filterable: it is
// what the owner has to fill.
export function RecipesSection({ centerId, centroId, canWrite }: { centerId: string; centroId?: string; canWrite: boolean }) {
  const t = useTranslations("resources.setup.recipes");
  const tRoot = useTranslations();
  const recipes = useResource<RecipeView[]>(() => listRecipes(centerId), [centerId]);
  const pools = useResource<SpotPool[]>(() => listSpotPools(centerId).catch(() => []), [centerId]);
  const services = useResource<Servicio[]>(() => getServicios(centroId).catch(() => []), [centroId]);
  const catalog = useResource<CatalogFunction[]>(() => getFunctions(true).catch(() => []), []);
  // A recipe's named person can be anyone who works in the center (not one function): the center's staff.
  const staff = useResource<PersonalEnAlcance[]>(() => listPersonalAll({}, centerId).catch(() => []), [centerId]);
  const [query, setQuery] = React.useState("");
  const [onlyUndecided, setOnlyUndecided] = React.useState(false);
  const [editing, setEditing] = React.useState<RecipeView | null>(null);

  const ok = <T,>(s: { kind: string; data?: T }, d: T): T => (s.kind === "ok" ? (s.data as T) : d);
  const poolList = ok(pools.state, [] as SpotPool[]);
  const serviceList = ok(services.state, [] as Servicio[]);
  const fnList = ok(catalog.state, [] as CatalogFunction[]);
  const staffList = ok(staff.state, [] as PersonalEnAlcance[]);

  const therapyName = (r: RecipeView) => serviceList.find((s) => s.id === r.serviceId)?.name ?? r.serviceSlug;
  const fnName = (slug: string) => {
    const f = fnList.find((c) => c.slug === slug);
    return f ? functionLabel(f, tRoot) : slug;
  };
  const personName = (id: string | null | undefined) => {
    const p = staffList.find((s) => s.id === id);
    return p ? staffName(p) : t("unknownPerson");
  };
  const isUndecided = (r: RecipeView) => !r.recipe || r.recipe.staff === "undecided";

  if (recipes.state.kind === "loading") return <Panel title={t("title")} description={t("description")}><LoadingPanel rows={6} /></Panel>;
  if (recipes.state.kind === "fail") return <ErrorState message={recipes.state.message} />;

  const all = recipes.state.data;
  const q = query.trim().toLowerCase();
  const rows = all.filter(
    (r) => (!onlyUndecided || isUndecided(r)) && (!q || therapyName(r).toLowerCase().includes(q) || r.serviceSlug.includes(q)),
  );
  const undecided = all.filter(isUndecided).length;

  const warningText = (w: RecipeWarning) =>
    tRoot(w.labelKey, { functions: (w.functions ?? []).map(fnName).join(" + "), person: personName(w.staffId) });
  const needText = (n: RecipeNeed) =>
    [
      n.people > 1 ? t("needPeople", { n: n.people }) : null,
      n.staffId ? personName(n.staffId) : (n.functions ?? []).map(fnName).join(" + "),
      n.patientsPerPerson > 1 ? `· ${t("needPatients", { n: n.patientsPerPerson })}` : null,
    ]
      .filter(Boolean)
      .join(" ");

  return (
    <>
      <Panel
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <span className={cn("text-sm tabular-nums", undecided > 0 ? "text-warning-foreground" : "text-muted-foreground")}>
              {t("undecidedCount", { n: undecided })}
            </span>
            <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="h-8 w-48" />
            <label className="flex h-8 items-center gap-2 text-sm">
              <Switch checked={onlyUndecided} onCheckedChange={setOnlyUndecided} />
              {t("onlyUndecided")}
            </label>
          </>
        }
      >
        {all.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState>{t("emptyFilter")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colTherapy")}</Th>
                <Th>{t("colTime")}</Th>
                <Th>{t("colPool")}</Th>
                <Th>{t("colWho")}</Th>
                {canWrite && <Th><span className="sr-only">{t("colActions")}</span></Th>}
              </>
            }
          >
            {rows.map((r) => {
              const rec = r.recipe;
              const pool = poolList.find((p) => p.id === rec?.poolId);
              return (
                <tr key={r.serviceId} className={cn(rec && !rec.active && "text-muted-foreground")}>
                  <Td>
                    <div className="font-medium">{therapyName(r)}</div>
                    {rec && !rec.active && <Badge variant="outline" className="mt-1">{t("retired")}</Badge>}
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {rec ? t(rec.per === "area" ? "perArea" : "perSession", { n: rec.minutes }) : <span className="text-muted-foreground">—</span>}
                  </Td>
                  <Td>
                    {!rec ? (
                      <span className="text-muted-foreground">—</span>
                    ) : pool ? (
                      <span>{pool.active ? pool.name : t("retiredPool", { name: pool.name })} <span className="text-muted-foreground tabular-nums">· {pool.spots}</span></span>
                    ) : (
                      <span className="text-muted-foreground">{t("noPool")}</span>
                    )}
                  </Td>
                  <Td>
                    <div className="space-y-1">
                      {rec ? <StatusBadge kind="recipeStaff" value={rec.staff} /> : <Badge variant="warning">{t("noRecipe")}</Badge>}
                      {rec && rec.staff !== "nobody" && rec.needs.length > 0 && (
                        <ul className="space-y-0.5 text-xs">{rec.needs.map((n, i) => <li key={i}>{needText(n)}</li>)}</ul>
                      )}
                      {r.warnings.filter((w) => w.warning !== "whoAttendsNotDecided").map((w, i) => (
                        <p key={i} className="text-xs text-warning-foreground">{warningText(w)}</p>
                      ))}
                    </div>
                  </Td>
                  {canWrite && (
                    <Td className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8" aria-label={t("colActions")} title={t("colActions")}>
                            <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing(r)}>{t("edit")}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </Td>
                  )}
                </tr>
              );
            })}
          </RecordTable>
        )}
      </Panel>
      {editing && (
        <RecipeSheet
          key={editing.serviceId}
          row={editing}
          therapy={therapyName(editing)}
          centerId={centerId}
          pools={poolList}
          catalog={fnList}
          staff={staffList}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            recipes.refresh();
          }}
        />
      )}
    </>
  );
}
