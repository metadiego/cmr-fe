"use client";

import * as React from "react";

import { listRecipes, listSpotPools } from "@/lib/api/availability-model";
import { perAreaServiceIds, poolNamesById } from "@/lib/resources/therapy-lookups";
import { useResource } from "@/hooks/use-resource";

/**
 * Which therapies count per area, and each spot pool's name, for one center (none = the active one).
 * Both reads need `resources.read`, like the old resources list they replace. While loading or on a
 * failure both are empty: the areas field hides and a refusal reason simply names no pool. `failed`
 * says a read failed and `reload` retries only what failed (the booking form blocks on it).
 */
export function useTherapyLookups(center?: string): {
  perAreaIds: Set<string>;
  poolNameById: Map<string, string>;
  failed: boolean;
  reload: () => void;
} {
  const recipes = useResource(() => listRecipes(center), [center]);
  const pools = useResource(() => listSpotPools(center), [center]);
  const perAreaIds = React.useMemo(
    () => perAreaServiceIds(recipes.state.kind === "ok" ? recipes.state.data : []),
    [recipes.state],
  );
  const poolNameById = React.useMemo(
    () => poolNamesById(pools.state.kind === "ok" ? pools.state.data : []),
    [pools.state],
  );
  const failed = recipes.state.kind === "fail" || pools.state.kind === "fail";
  const reload = () => {
    if (recipes.state.kind === "fail") recipes.reload();
    if (pools.state.kind === "fail") pools.reload();
  };
  return { perAreaIds, poolNameById, failed, reload };
}
