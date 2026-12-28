"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { getMissedDistribution, putMissedDistribution, type MissedDistribution } from "@/lib/api/callcenter-missed-distribution";
import {
  changedMissedWeights,
  estimatedSharePercent,
  isValidMissedDoNotCallDays,
  isValidMissedStaleDays,
  isValidMissedStaleMaxPerPass,
  isValidMissedWeight,
} from "@/lib/comunicaciones/callcenter-missed-distribution";
import { apiErrorLabel } from "@/lib/api/errors";
import { ApiError } from "@/lib/api/types";
import { useCan } from "@/hooks/use-can";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, RecordTable, Th, Td, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { FormFooter } from "@/components/kit/form-footer";
import { Tooltip } from "@/components/ui/tooltip";

type LoadState =
  | { kind: "loading" }
  | { kind: "ok"; data: MissedDistribution }
  | { kind: "forbidden" }
  | { kind: "fail"; message: string };

// cmr-be #917, handoff-perdidas-pesos-y-reasignacion.md §1: who gets the missed calls and how much.
// `callcenter.missed.assign` only — hidden entirely for anyone else, and ALSO if the GET itself 403s
// (a stale permission cache showing the section a beat before the BE agrees is worse than a blank
// gap). A plain fetch, not `useResource`: that hook flattens every failure to a string message, and
// telling "forbidden" apart from a real error needs the raw `ApiError.status`.
export function CallcenterMissedDistributionPanel() {
  const t = useTranslations("callcenterConfig.distribution");
  const tRoot = useTranslations();
  const { can, ready } = useCan();
  const canAssign = ready && can("callcenter.missed.assign");
  const [state, setState] = React.useState<LoadState>({ kind: "loading" });

  React.useEffect(() => {
    if (!canAssign) return;
    let active = true;
    getMissedDistribution()
      .then((data) => {
        if (active) setState({ kind: "ok", data });
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) setState({ kind: "forbidden" });
        else setState({ kind: "fail", message: apiErrorLabel(err, tRoot) });
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAssign]);

  if (!canAssign || state.kind === "forbidden") return null;

  return (
    <Panel title={t("title")} actions={<Link href="/monitoring/change-log" className="text-sm text-primary hover:underline">{t("changeLog")}</Link>}>
      {state.kind === "loading" && <LoadingPanel rows={4} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" && <DistributionForm distribution={state.data} onSaved={(d) => setState({ kind: "ok", data: d })} />}
    </Panel>
  );
}

function DistributionForm({ distribution, onSaved }: { distribution: MissedDistribution; onSaved: (d: MissedDistribution) => void }) {
  const t = useTranslations("callcenterConfig.distribution");
  const tRoot = useTranslations();
  const [weights, setWeights] = React.useState<Map<string, number>>(() => new Map(distribution.operators.map((o) => [o.staffId, o.weight])));
  const [staleDays, setStaleDays] = React.useState(String(distribution.staleDays));
  const [staleMaxPerPass, setStaleMaxPerPass] = React.useState(String(distribution.staleMaxPerPass));
  const [doNotCallDays, setDoNotCallDays] = React.useState(String(distribution.doNotCallDays));

  const staleDaysN = Number(staleDays);
  const staleMaxPerPassN = Number(staleMaxPerPass);
  const doNotCallDaysN = Number(doNotCallDays);
  const invalidStaleDays = !isValidMissedStaleDays(staleDaysN);
  const invalidStaleMaxPerPass = !isValidMissedStaleMaxPerPass(staleMaxPerPassN);
  const invalidDoNotCallDays = !isValidMissedDoNotCallDays(doNotCallDaysN);
  const invalidWeight = [...weights.values()].some((w) => !isValidMissedWeight(w));
  const reason = invalidWeight
    ? t("weightInvalid")
    : invalidStaleDays
      ? t("staleDaysInvalid")
      : invalidStaleMaxPerPass
        ? t("staleMaxPerPassInvalid")
        : invalidDoNotCallDays
          ? t("doNotCallDaysInvalid")
          : null;
  const blocked = invalidWeight || invalidStaleDays || invalidStaleMaxPerPass || invalidDoNotCallDays;

  const { submitting, submit } = useSubmit(
    async () => {
      const changedWeights = changedMissedWeights(
        distribution.operators.map((o) => ({ staffId: o.staffId, weight: o.weight })),
        weights,
      );
      return putMissedDistribution({
        ...(changedWeights.length ? { weights: changedWeights } : {}),
        ...(staleDaysN !== distribution.staleDays ? { staleDays: staleDaysN } : {}),
        ...(staleMaxPerPassN !== distribution.staleMaxPerPass ? { staleMaxPerPass: staleMaxPerPassN } : {}),
        ...(doNotCallDaysN !== distribution.doNotCallDays ? { doNotCallDays: doNotCallDaysN } : {}),
      });
    },
    { successMessage: t("saved"), onSuccess: onSaved },
  );

  function setWeight(staffId: string, raw: string) {
    const n = Number(raw);
    setWeights((prev) => new Map(prev).set(staffId, raw.trim() === "" ? NaN : n));
  }

  return (
    <div className="space-y-4 p-5">
      <p className="text-xs text-muted-foreground">{t("help")}</p>
      <RecordTable
        head={
          <>
            <Th>{t("col.operator")}</Th>
            <Th>{t("col.onDuty")}</Th>
            <Th right>{t("col.weight")}</Th>
            <Th right>{t("col.estimatedShare")}</Th>
          </>
        }
      >
        {distribution.operators.map((o) => {
          const weight = weights.get(o.staffId) ?? o.weight;
          const share = estimatedSharePercent(
            Number.isFinite(weight) ? weight : 0,
            distribution.operators.map((x) => ({ weight: weights.get(x.staffId) ?? x.weight, onDuty: x.onDuty })),
          );
          return (
            <tr key={o.staffId} className={o.eligible ? undefined : "opacity-60"}>
              <Td>
                {o.eligible ? (
                  o.staffName ?? o.staffId
                ) : (
                  <Tooltip content={t("ineligibleHint")}>
                    <span>{o.staffName ?? o.staffId}</span>
                  </Tooltip>
                )}
                {weight === 0 && <Badge variant="outline" className="ml-2">{t("excludedBadge")}</Badge>}
              </Td>
              <Td>{o.onDuty ? <Badge variant="secondary">{tRoot("common.yes")}</Badge> : <span className="text-muted-foreground">—</span>}</Td>
              <Td className="text-right">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={Number.isNaN(weight) ? "" : weight}
                  aria-invalid={!isValidMissedWeight(weight)}
                  className="ml-auto w-24 text-right"
                  onChange={(e) => setWeight(o.staffId, e.target.value)}
                />
              </Td>
              <Td className="text-right tabular-nums text-muted-foreground">{share == null ? "—" : `${share}%`}</Td>
            </tr>
          );
        })}
      </RecordTable>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{t("staleDays")}</span>
          <Input
            type="number"
            min={0}
            max={30}
            value={staleDays}
            aria-invalid={invalidStaleDays}
            onChange={(e) => setStaleDays(e.target.value)}
          />
          <span className="text-xs text-muted-foreground">{t("staleDaysHint")}</span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{t("staleMaxPerPass")}</span>
          <Input
            type="number"
            min={1}
            max={500}
            value={staleMaxPerPass}
            aria-invalid={invalidStaleMaxPerPass}
            onChange={(e) => setStaleMaxPerPass(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{t("doNotCallDays")}</span>
          <Input
            type="number"
            min={0}
            max={3650}
            value={doNotCallDays}
            aria-invalid={invalidDoNotCallDays}
            onChange={(e) => setDoNotCallDays(e.target.value)}
          />
        </label>
      </div>

      <FormFooter primary={{ label: t("save"), onClick: () => submit() }} reason={reason} blocked={blocked} submitting={submitting} />
    </div>
  );
}
