// Read-only SMS conversation (cmr-be PR #1043): the texts sent and received, for the Marypili panel and
// a patient's «SMS» tab. Hand-typed ahead of `gen:api` like the rest of the assistant report client.

import { apiFetchPaged } from "./client";
import type { Paginated } from "./types";

export type SmsSource = "conversation" | "followup" | "location";
export type SmsDirection = "inbound" | "outbound";
export type SmsAuthor = "caller" | "assistant" | "followup";

export type SmsMessage = {
  id: string;
  source: SmsSource;
  direction: SmsDirection;
  number: string;
  /** null for a location SMS: only the fact that it went out is stored. */
  body: string | null;
  author: SmsAuthor;
  status: string;
  at: string;
  callId: string | null;
  patientId: string | null;
  patientName: string | null;
};

export type SmsMessagesParams = {
  patientId?: string;
  number?: string;
  desde?: string;
  hasta?: string;
  direction?: SmsDirection;
  page?: number;
  limit?: number;
};

export function listSmsMessages(
  params: SmsMessagesParams,
  centerIds?: readonly string[],
): Promise<Paginated<SmsMessage>> {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
  if (centerIds && centerIds.length > 0) sp.set("centerIds", centerIds.join(","));
  return apiFetchPaged<SmsMessage>(`/callcenter/sms/messages?${sp}`);
}
