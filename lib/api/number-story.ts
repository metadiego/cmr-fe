// The story of a call's number (cmr-be PR #1014, `GET callcenter/calls/:id/number-history`,
// docs/specs/callcenter-historia-del-numero.md §3): who it is, what happened to the call clicked, and
// every call of the number in the window. Hand-typed ahead of `gen:api`.

import { apiFetch } from "./client";
import type { MissedVerdict } from "./calls-report";

export type NumberStoryPatient = {
  patientId: string;
  name: string;
  medicalRecordNumber: string | null;
  centerId: string;
  centerName: string;
};

export type NumberStoryStaffRef = { extension: string | null; staffId: string | null; staffName: string | null };

export type NumberStoryLeg = {
  callId: string;
  /** entry | assistant | transfer; null = not linked yet (its own journey). */
  role: string | null;
  pbx: string;
  assistant: boolean;
  extension: string | null;
  staffId: string | null;
  staffName: string | null;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  talkSeconds: number | null;
  answered: boolean;
};

export type NumberStoryCall = {
  handledBy: string;
  answered: boolean;
  startedAt: string | null;
  line: string | null;
  lineLabelKey: string | null;
  channel: string | null;
  pbx: string;
  /** Pasó por Maripili. */
  wentToAssistant: boolean;
  /** The extensions its switchboard legs rang at, as stored (a ring group is one). */
  rang: string[];
  answeredBy: NumberStoryStaffRef[];
  hungUpAfterSeconds: number | null;
  quickHangup: boolean;
  legs: NumberStoryLeg[];
};

export const NUMBER_STORY_HEADLINE_KINDS = [
  "no_number",
  "outbound",
  "answered",
  "answered_by_assistant",
  "unattended",
  "quick_hangup",
  "repeat_quick_hangup",
  "called_back",
  "answered_later",
] as const;
export type NumberStoryHeadlineKind = (typeof NUMBER_STORY_HEADLINE_KINDS)[number];

export type NumberStoryHeadline = {
  kind: NumberStoryHeadlineKind;
  labelKey: string;
  params: {
    staffName?: string | null;
    staffId?: string | null;
    extension?: string | null;
    at?: string;
    seconds?: number | null;
    quickHangups?: number;
    days?: number;
    contactKind?: string;
  };
};

export type NumberStorySummary = {
  inbound: number;
  answered: number;
  missed: number;
  quickHangups: number;
  outbound: number;
  outboundAnswered: number;
  callbacks: number;
  hangupPattern: "quick_hangup" | "repeat_quick_hangup" | null;
};

export type NumberStoryInboundEntry = {
  kind: "inbound";
  callId: string;
  journeyId: string;
  current: boolean;
  startedAt: string | null;
  line: string | null;
  lineLabelKey: string | null;
  channel: string | null;
  handledBy: string;
  answered: boolean;
  answeredBy: NumberStoryStaffRef[];
  durationSeconds: number | null;
  quickHangup: boolean;
  verdict: MissedVerdict | null;
  labelKey: string | null;
  wonBackBy: { at: string; kind: string; staffId: string | null; staffName: string | null; extension: string | null } | null;
};

export type NumberStoryOutboundEntry = {
  kind: "outbound";
  callId: string;
  current: boolean;
  startedAt: string | null;
  extension: string | null;
  staffId: string | null;
  staffName: string | null;
  /** The CUSTOMER answered. */
  answered: boolean;
  talkSeconds: number | null;
};

export type NumberStoryCallbackEntry = {
  kind: "callback";
  at: string;
  staffId: string | null;
  staffName: string | null;
  extension: string | null;
  status: string;
};

export type NumberStoryHistoryEntry = NumberStoryInboundEntry | NumberStoryOutboundEntry | NumberStoryCallbackEntry;

export type NumberStory = {
  number: string | null;
  window: { from: string; to: string; days: number };
  patients: NumberStoryPatient[];
  /** Patients with the number in centers the reader may not see: counted, never named. */
  patientsInOtherCenters: number;
  call: NumberStoryCall | null;
  summary: NumberStorySummary | null;
  headline: NumberStoryHeadline;
  history: NumberStoryHistoryEntry[];
};

export const NUMBER_STORY_DEFAULT_DAYS = 30;
export const NUMBER_STORY_WINDOW_CHOICES = [7, 30, 90] as const;

/** `callcenter.read`, `callcenter.missed.assign` or `callcenter.missed.work` — whoever may open the
 *  missed list that links here may open this too. 404 `callcenter.call_not_found` when `callId` is gone. */
export function getCallNumberHistory(callId: string, days: number = NUMBER_STORY_DEFAULT_DAYS): Promise<NumberStory> {
  const sp = new URLSearchParams({ days: String(days) });
  return apiFetch<NumberStory>(`/callcenter/calls/${encodeURIComponent(callId)}/number-history?${sp.toString()}`, {}, null);
}
