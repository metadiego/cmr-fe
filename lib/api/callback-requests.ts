import { apiFetch, apiFetchPaged } from "./client";
import type { Paginated } from "./types";

// Written callback requests of the voice assistant (cmr-be PR #1027): what Maripili promised, worked
// from any day until someone closes it. Declared by hand until `gen:api` brings the schema in.
export type CallbackRequestFilter = "pending" | "done" | "all";

export type CallbackRequest = {
  id: string;
  number: string;
  name: string | null;
  reason: string | null;
  service: string | null;
  promisedDate: string | null;
  centerId: string | null;
  source: "assistant" | "staff";
  channel: "call" | "sms" | "manual";
  externalId: string | null;
  status: "pending" | "done";
  createdAt: string;
  createdByName: string | null;
  doneAt: string | null;
  doneByName: string | null;
  doneNote: string | null;
};

export type CallbackRequestPage = Paginated<CallbackRequest>;

export function listCallbackRequests(
  status: CallbackRequestFilter,
  opts: { limit?: number; page?: number } = {},
): Promise<CallbackRequestPage> {
  const qs = new URLSearchParams({ status, limit: String(opts.limit ?? 100), page: String(opts.page ?? 1) });
  return apiFetchPaged<CallbackRequest>(`/callcenter/callback-requests?${qs}`);
}

export type CallbackRequestInput = {
  number: string;
  name?: string;
  reason?: string;
  service?: string;
  promisedDate?: string;
  centerId?: string;
};

export function createCallbackRequest(input: CallbackRequestInput): Promise<CallbackRequest> {
  return apiFetch<CallbackRequest>(`/callcenter/callback-requests`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function closeCallbackRequest(id: string, note: string | null): Promise<CallbackRequest> {
  return apiFetch<CallbackRequest>(`/callcenter/callback-requests/${encodeURIComponent(id)}/done`, {
    method: "POST",
    body: JSON.stringify({ note: note || undefined }),
  });
}
