"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { WhatsappIcon } from "@hugeicons/core-free-icons";

import {
  getWhatsAppMessage,
  getWhatsAppRecipients,
  sendWhatsAppMessage,
  type WhatsAppGroup,
  type WhatsAppRecipient,
} from "@/lib/api/whatsapp";
import { useWhatsAppStatus } from "@/hooks/use-whatsapp-status";
import { missingFields } from "@/lib/forms/missing";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";

const POLL_MS = 2500;
const POLL_TIMEOUT_MS = 60_000;

// Consulta el envío hasta `sent`/`failed`, o hasta los 60s del handoff (sigue en cola: no es un
// fallo). Corre DESTAPADA del diálogo (que ya se cerró al encolar) — el resultado es un toast, no
// un estado de UI que alguien tenga que quedarse mirando.
async function pollWhatsAppMessage(id: string, centerId: string, t: (key: string) => string) {
  const start = Date.now();
  while (Date.now() - start < POLL_TIMEOUT_MS) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    try {
      const msg = await getWhatsAppMessage(id, centerId);
      if (msg.status === "sent") {
        toast.success(t("sentOk"));
        return;
      }
      if (msg.status === "failed") {
        toast.error(msg.lastError || t("sendFailed"));
        return;
      }
    } catch {
      /* lectura transitoria fallida: se sigue intentando hasta el límite */
    }
  }
  toast(t("stillQueued"));
}

function WhatsAppSendDialog({
  open,
  onOpenChange,
  centerId,
  groups,
  getImage,
  defaultCaption,
  purpose,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  centerId: string;
  groups: WhatsAppGroup[];
  getImage: () => Promise<Blob | null>;
  defaultCaption?: string;
  purpose: string;
}) {
  const t = useTranslations("whatsapp");
  const [recipients, setRecipients] = React.useState<WhatsAppRecipient[]>([]);
  // El pie de imagen, «recordar» y los campos sueltos se reinician a su default en cada apertura —
  // ajustados DURANTE EL RENDER (useDialogForm), no en un efecto (react-hooks/set-state-in-effect).
  const [form, updateForm] = useDialogForm(
    () => ({ numberInput: "", groupValue: "", caption: defaultCaption ?? "", remember: true }),
    open,
  );

  // Los destinatarios recordados sí son una lectura async: setRecipients corre dentro del .then,
  // nunca sincrónico en el cuerpo del efecto.
  React.useEffect(() => {
    if (!open) return;
    let active = true;
    getWhatsAppRecipients(purpose, centerId)
      .then((r) => active && setRecipients(r))
      .catch(() => active && setRecipients([]));
    return () => {
      active = false;
    };
  }, [open, centerId, purpose]);

  function addNumber() {
    const v = form.numberInput.trim();
    if (!v) return;
    setRecipients((rs) => (rs.some((r) => r.chatId === v) ? rs : [...rs, { chatId: v, label: v }]));
    updateForm({ numberInput: "" });
  }
  function addGroup(groupId: string) {
    const g = groups.find((x) => x.id === groupId);
    if (!g) return;
    setRecipients((rs) => (rs.some((r) => r.chatId === g.id) ? rs : [...rs, { chatId: g.id, label: g.name }]));
    updateForm({ groupValue: "" });
  }
  function removeRecipient(chatId: string) {
    setRecipients((rs) => rs.filter((r) => r.chatId !== chatId));
  }

  const missing = missingFields([[t("noRecipients"), recipients.length > 0]]);

  const submit = useSubmit(
    async () => {
      const blob = await getImage();
      if (!blob) throw new Error(t("noImage"));
      const sent = await sendWhatsAppMessage(centerId, {
        image: blob,
        purpose,
        caption: form.caption.trim() || undefined,
        recipients,
        remember: form.remember,
      });
      void pollWhatsAppMessage(sent.id, centerId, t);
      return sent;
    },
    { onSuccess: () => onOpenChange(false) },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("dialogTitle")}
      missing={missing}
      submitting={submit.submitting}
      onSubmit={() => {}}
      actions={[{ label: t("send"), onClick: () => void submit.submit() }]}
      size="sm"
    >
      <Field label={t("recipients")} htmlFor="wa-number">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {recipients.map((r) => (
            <Badge key={r.chatId} variant="outline" className="gap-1 pr-1">
              {r.label}
              <button
                type="button"
                onClick={() => removeRecipient(r.chatId)}
                aria-label={t("remove")}
                className="opacity-60 hover:opacity-100"
              >
                ×
              </button>
            </Badge>
          ))}
          {recipients.length === 0 && <span className="text-xs text-muted-foreground">{t("emptyRecipients")}</span>}
        </div>
        <div className="flex gap-2">
          <Input
            id="wa-number"
            value={form.numberInput}
            onChange={(e) => updateForm({ numberInput: e.target.value })}
            placeholder={t("numberPlaceholder")}
            className="h-9 flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addNumber();
              }
            }}
          />
          <Button type="button" size="sm" variant="outline" onClick={addNumber}>
            {t("add")}
          </Button>
        </div>
      </Field>

      {groups.length > 0 && (
        <Field label={t("group")} htmlFor="wa-group">
          <Select value={form.groupValue} onValueChange={addGroup}>
            <SelectTrigger id="wa-group" className="h-9 w-full">
              <SelectValue placeholder={t("groupPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      <Field label={t("caption")} htmlFor="wa-caption">
        <Input id="wa-caption" value={form.caption} onChange={(e) => updateForm({ caption: e.target.value })} className="h-9" />
      </Field>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={form.remember} onCheckedChange={(v) => updateForm({ remember: !!v })} />
        {t("remember")}
      </label>
    </FormDialog>
  );
}

// Botón WhatsApp de una tarjeta (hoy: cierre diario, components/reportes/estadisticas-diarias-view.tsx).
// Sin `whatsapp.send`, es EXACTAMENTE el botón de siempre (abre wa.me con texto) — no perder lo que
// funciona (handoff .personal/handoff-whatsapp-imagen-cierre.md). Con el permiso, manda la MISMA
// imagen que Snapshot por nuestro WhatsApp (wahub), con destinatarios recordados por centro.
export function WhatsAppCardButton({
  centerId,
  canSend,
  getImage,
  defaultCaption,
  legacyDisabled,
  legacyOnClick,
  label,
  purpose = "daily-stats",
}: {
  centerId?: string | null;
  canSend: boolean;
  getImage: () => Promise<Blob | null>;
  defaultCaption?: string;
  legacyDisabled?: boolean;
  legacyOnClick: () => void;
  label: React.ReactNode;
  purpose?: string;
}) {
  const t = useTranslations("whatsapp");
  const status = useWhatsAppStatus(canSend ? centerId : null);
  const [open, setOpen] = React.useState(false);

  if (!canSend) {
    return (
      <Button variant="outline" size="sm" onClick={legacyOnClick} disabled={legacyDisabled}>
        <HugeiconsIcon icon={WhatsappIcon} className="size-4" /> {label}
      </Button>
    );
  }

  const disabled = !centerId || !status || !status.available;
  const reasonKey = status && !status.available && status.reason ? `unavailable.${status.reason}` : null;
  const button = (
    <Button variant="outline" size="sm" onClick={() => setOpen(true)} disabled={disabled}>
      <HugeiconsIcon icon={WhatsappIcon} className="size-4" /> {label}
    </Button>
  );

  return (
    <>
      {reasonKey ? (
        <Tooltip content={t(reasonKey)}>
          <span className="inline-flex">{button}</span>
        </Tooltip>
      ) : (
        button
      )}
      {centerId && (
        <WhatsAppSendDialog
          open={open}
          onOpenChange={setOpen}
          centerId={centerId}
          groups={status?.groups ?? []}
          getImage={getImage}
          defaultCaption={defaultCaption}
          purpose={purpose}
        />
      )}
    </>
  );
}
