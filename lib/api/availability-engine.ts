import { apiFetch, apiFetchPaged, oneCenterPath, tenantOf } from "./client";
import type { Paginated } from "./types";
import { differencesQuery } from "../resources/engine-compare";

// The therapy availability ENGINE of each center and the comparison of the two engines (cmr-be #919,
// handoff docs/specs/therapy-availability-compare-and-switch-handoff.md). Every center starts on `old`.
// Reading the engines needs resources.read; comparisons resources.engine.compare; switching
// resources.engine.switch (no role has the last two by default).

export type AvailabilityEngine = "old" | "new";
export type RunStatus = "running" | "done" | "failed" | "interrupted";
export type DecidedBy = "pool" | "team" | "patient" | "window" | "maxPerPatient" | "time" | "count" | "configuration";
export const EXPECTED_KINDS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] as const;
export type ExpectedKind = (typeof EXPECTED_KINDS)[number];

export interface CenterEngine {
  centerId: string;
  engine: AvailabilityEngine;
}

export interface EngineWarning {
  warning: "whoAttendsNotDecided" | "needNotCheckable";
  functions?: string[];
}

export interface ComparisonRun {
  id: string;
  clinicId: string;
  fromDate: string;
  toDate: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  startedBy: string | null;
  services: number;
  startsJudged: number;
  differences: number;
  expected: number;
  surprises: number;
  error: string | null;
}

export interface ComparisonDifference {
  id: string;
  serviceId: string;
  serviceSlug: string;
  date: string;
  /** null = about the service as a whole (decidedBy configuration). */
  time: string | null;
  oldFits: boolean | null;
  oldReasonKey: string | null;
  oldFreeStations: number | null;
  newFits: boolean | null;
  newReasonKey: string | null;
  newFreeStations: number | null;
  decidedBy: DecidedBy;
  /** null = a surprise. */
  expectedKind: ExpectedKind | null;
  warnings: EngineWarning[];
}

export interface ComparisonGroup {
  expectedKind: ExpectedKind | null;
  decidedBy: DecidedBy;
  count: number;
  services: { serviceId: string; serviceSlug: string; count: number }[];
  samples: ComparisonDifference[];
}

export interface ComparisonReport {
  run: ComparisonRun;
  totals: { differences: number; expected: number; surprises: number; withWarnings: number };
  /** Groups come surprises first. */
  groups: ComparisonGroup[];
  /** e.g. ['patient']: the run judges without a patient, so that check is not exercised. */
  notExercised: string[];
}

export interface DifferencesFilter {
  expectedKind?: ExpectedKind | "surprise";
  decidedBy?: DecidedBy;
  serviceId?: string;
  page?: number;
  limit?: number;
}

const at = (path: string, centerId: string) => oneCenterPath(path, centerId);

/** The engine of every center the caller reads (`centerIds` = null → every one in scope). */
export async function listEngines(centerIds: string[] | null): Promise<CenterEngine[]> {
  return apiFetch<CenterEngine[]>(await oneCenterPath(`/resources/engine`, centerIds), {}, tenantOf(centerIds));
}

/** To `new` answers 428 first (apiFetch asks the shared dialog, then repeats); to `old` is immediate. */
export function setEngine(centerId: string, engine: AvailabilityEngine): Promise<CenterEngine> {
  return apiFetch<CenterEngine>(`/resources/engine/${centerId}`, { method: "PUT", body: JSON.stringify({ engine }) }, centerId);
}

/** 202 with the runs created (running). 409 `resources.comparison.running` when one is already running. */
export function startComparison(centerId: string, days: number): Promise<ComparisonRun[]> {
  return apiFetch<ComparisonRun[]>(
    `/resources/engine/comparisons`,
    { method: "POST", body: JSON.stringify({ centerIds: [centerId], days }) },
    centerId,
  );
}

/** Newest first; the last 5 of the center are kept. */
export async function listComparisons(centerId: string): Promise<ComparisonRun[]> {
  return apiFetch<ComparisonRun[]>(await at(`/resources/engine/comparisons`, centerId), {}, centerId);
}

export async function getComparison(id: string, centerId: string): Promise<ComparisonReport> {
  return apiFetch<ComparisonReport>(await at(`/resources/engine/comparisons/${id}`, centerId), {}, centerId);
}

export async function listDifferences(id: string, f: DifferencesFilter, centerId: string): Promise<Paginated<ComparisonDifference>> {
  const path = await at(`/resources/engine/comparisons/${id}/differences?${differencesQuery(f)}`, centerId);
  return apiFetchPaged<ComparisonDifference>(path, {}, centerId);
}
