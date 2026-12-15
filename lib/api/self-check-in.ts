import { apiFetch } from "./client";
import { env } from "@/lib/env";
import { ApiError, type ApiEnvelope, type ApiErrorShape } from "./types";

// Patient self check-in via a daily printed QR (cmr-be #798, handoff
// .personal/handoff-autoregistro-qr-diario.md). Front desk prints the QR (authenticated); the
// patient then scans it and uses /check-in through the PUBLIC lookup/arrive routes below — no
// session, so these never go through `apiFetch` (which attaches a Supabase bearer token).

export interface SelfCheckInQr {
  centerId: string;
  date: string;
  token: string;
  /** e.g. "/check-in?c=<centerId>&t=<token>" — resolve against window.location.origin to print. */
  path: string;
}

/** 404 (labelKey selfCheckIn.off) when the center hasn't turned self check-in on. */
export function getSelfCheckInQr(centerId: string): Promise<SelfCheckInQr> {
  return apiFetch<SelfCheckInQr>("/self-check-in/qr", {}, centerId);
}

/** Which fact the center identifies the patient by on the public /check-in page (cmr-be #888). */
export type SelfCheckInIdentifier = "record" | "phone";

export interface SelfCheckInSettingsResult {
  clinicId: string;
  previous: boolean;
  current: boolean;
  previousIdentifier?: SelfCheckInIdentifier;
  currentIdentifier?: SelfCheckInIdentifier;
}

export interface SelfCheckInSetting {
  clinicId: string;
  selfCheckInEnabled: boolean;
  selfCheckInIdentifier: SelfCheckInIdentifier;
}

// The switch per center, for the desk (cmr-be #844, handoff icono-autoregistro-oculto): permission
// `frontdesk.read`, deliberately NOT `settings.panel` — see use-self-check-in-enabled.ts for why that
// distinction is the whole point of this endpoint.
export function getSelfCheckInSettings(centerId?: string): Promise<SelfCheckInSetting[]> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch<SelfCheckInSetting[]>(`/self-check-in/settings${qs}`, {}, centerId);
}

// Configuración → Apariencia. The BE merges into the center's preferences and echoes `previous`
// back, so a caller that needs to revert never has to have backed it up separately.
export function setSelfCheckInEnabled(centerId: string, enabled: boolean): Promise<SelfCheckInSettingsResult> {
  return apiFetch<SelfCheckInSettingsResult>(
    "/self-check-in/settings",
    { method: "PUT", body: JSON.stringify({ selfCheckInEnabled: enabled }) },
    centerId,
  );
}

// Same endpoint, the other field (cmr-be #888, handoff handoff-auto-registro-por-record.md): which
// fact — record number or phone — identifies the patient on the public check-in page.
export function setSelfCheckInIdentifier(centerId: string, identifier: SelfCheckInIdentifier): Promise<SelfCheckInSettingsResult> {
  return apiFetch<SelfCheckInSettingsResult>(
    "/self-check-in/settings",
    { method: "PUT", body: JSON.stringify({ selfCheckInIdentifier: identifier }) },
    centerId,
  );
}

export interface SelfCheckInTodayPatient {
  patientId: string;
  arrivedAt: string;
}

export interface SelfCheckInToday {
  date: string;
  count: number;
  patients: SelfCheckInTodayPatient[];
}

// cmr-be #802, handoff .personal/handoff-autoregistro-aviso-contador-icono.md — the QR icon's badge
// and the patient list's mini icon both read from here. Reception session, active center.
export function getSelfCheckInToday(centerId: string): Promise<SelfCheckInToday> {
  return apiFetch<SelfCheckInToday>("/self-check-in/today", {}, centerId);
}

// Authenticated counterpart of getPublicSelfCheckInIdentifier (handoff-hoja-de-citas-auto-registro):
// used by the printed appointment sheet to decide whether to show its self check-in hint, and which
// identifier to mention. 404 (labelKey selfCheckIn.off) when the center has it turned off.
export function getSelfCheckInIdentifier(centerId?: string): Promise<{ identifier: SelfCheckInIdentifier }> {
  return apiFetch<{ identifier: SelfCheckInIdentifier }>("/self-check-in/identifier", {}, centerId);
}

export interface SelfCheckInItem {
  kind: "medical" | "service";
  time: string | null;
  label: string;
  doctor: string | null;
  arrived: boolean;
}

export interface SelfCheckInPatient {
  patientId: string;
  /** Short, e.g. "ANA MARIA R." — never the full legal name on a public page. */
  name: string;
  items: SelfCheckInItem[];
}

export interface SelfCheckInArriveResult {
  labelKey: string;
  name: string;
  marked: boolean;
  alreadyHere: boolean;
  items: SelfCheckInItem[];
}

// The public lookup/arrive routes carry no session at all: a bare fetch against the BE, parsing the
// same { data, meta } / { error } envelope apiFetch does, but without auth headers, token refresh or
// the confirmation-shield retry loop (none of that applies to an anonymous visitor).
async function publicRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${env.API_BASE_URL}/api/v2${path}`, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body as ApiErrorShape | null)?.error;
    throw new ApiError(err?.code ?? "INTERNAL_ERROR", err?.message ?? res.statusText, res.status, err?.details, err?.labelKey, err);
  }
  return (body as ApiEnvelope<T> | null)?.data as T;
}

/** 403 (labelKey selfCheckIn.qrExpired) when the QR isn't today's, or is another center's. */
export function lookupSelfCheckIn(c: string, t: string, query: { phone?: string; record?: string }): Promise<SelfCheckInPatient[]> {
  const params = new URLSearchParams({ c, t });
  if (query.phone) params.set("phone", query.phone);
  if (query.record) params.set("record", query.record);
  return publicRequest<SelfCheckInPatient[]>(`/self-check-in/public/lookup?${params.toString()}`);
}

// Which field /check-in must ask for, per the QR's own center (cmr-be #888). Same 403/404 rules as
// lookup: qrExpired if the QR isn't today's or isn't that center's, `selfCheckIn.off` if the center
// has self check-in turned off.
export function getPublicSelfCheckInIdentifier(c: string, t: string): Promise<{ identifier: SelfCheckInIdentifier }> {
  const params = new URLSearchParams({ c, t });
  return publicRequest<{ identifier: SelfCheckInIdentifier }>(`/self-check-in/public/identifier?${params.toString()}`);
}

/** 404 (labelKey selfCheckIn.nothingToday) when the patient has nothing today at that center. */
export function markSelfCheckInArrival(c: string, t: string, patientId: string): Promise<SelfCheckInArriveResult> {
  return publicRequest<SelfCheckInArriveResult>("/self-check-in/public/arrive", {
    method: "POST",
    body: JSON.stringify({ c, t, patientId }),
  });
}
