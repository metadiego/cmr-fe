import { apiFetch } from "./client";

// Nuestro WhatsApp (wahub en el .172), no wa.me. Handoff .personal/handoff-whatsapp-imagen-cierre.md
// (cmr-be #816/#817). Todos los endpoints piden `whatsapp.send`; el BE responde sus errores con
// labelKey `whatsapp.*`, traducidos por toastError contra el namespace raíz `whatsapp` (messages/*.json).

export type WhatsAppUnavailableReason = "noRelay" | "stale" | "sessionDown";

export interface WhatsAppGroup {
  id: string;
  name: string;
}

export interface WhatsAppStatus {
  clinicId: string;
  available: boolean;
  reason?: WhatsAppUnavailableReason | null;
  sessionStatus?: string;
  phone?: string | null;
  lastSeenAt?: string | null;
  groups: WhatsAppGroup[];
}

export function getWhatsAppStatus(centerId: string): Promise<WhatsAppStatus> {
  return apiFetch<WhatsAppStatus>(`/communications/whatsapp/status?centerIds=${centerId}`, {}, centerId);
}

export interface WhatsAppRecipient {
  // Un número (17875551234, +1 787…, o 10 dígitos que el BE completa con el 1) o un grupo (…@g.us,
  // de status.groups). El BE valida (400 whatsapp.badRecipient); el FE no normaliza nada.
  chatId: string;
  label: string;
}

export function getWhatsAppRecipients(purpose: string, centerId: string): Promise<WhatsAppRecipient[]> {
  return apiFetch<{ recipients: WhatsAppRecipient[] }>(
    `/communications/whatsapp/recipients?purpose=${encodeURIComponent(purpose)}&centerIds=${centerId}`,
    {},
    centerId,
  ).then((r) => r.recipients ?? []);
}

export interface WhatsAppMessageSent {
  id: string;
  status: "queued" | "sending" | "sent" | "failed";
  results?: unknown;
  lastError?: string | null;
}

export function sendWhatsAppMessage(
  centerId: string,
  opts: { image: Blob; purpose: string; caption?: string; recipients: WhatsAppRecipient[]; remember: boolean },
): Promise<WhatsAppMessageSent> {
  const form = new FormData();
  form.append("image", opts.image, "card.png");
  form.append("purpose", opts.purpose);
  if (opts.caption) form.append("caption", opts.caption);
  form.append("recipients", JSON.stringify(opts.recipients));
  form.append("remember", String(opts.remember));
  return apiFetch<WhatsAppMessageSent>(`/communications/whatsapp/messages?centerIds=${centerId}`, { method: "POST", body: form }, centerId);
}

export function getWhatsAppMessage(id: string, centerId: string): Promise<WhatsAppMessageSent> {
  return apiFetch<WhatsAppMessageSent>(`/communications/whatsapp/messages/${id}?centerIds=${centerId}`, {}, centerId);
}
