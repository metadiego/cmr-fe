"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Location01Icon } from "@hugeicons/core-free-icons";

import type { SmsMessage } from "@/lib/api/callcenter-sms";
import { groupSmsThreads, type SmsThread } from "@/lib/comunicaciones/sms-threads";
import { formatPhone } from "@/lib/patients/phone-list";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/kit/panel";

/** The one SMS thread view: the Marypili panel and a patient's «SMS» tab both render it. */
export function SmsThreadList({ messages }: { messages: readonly SmsMessage[] }) {
  const t = useTranslations("callcenter.sms");
  const threads = React.useMemo(() => groupSmsThreads(messages), [messages]);
  if (threads.length === 0) return <EmptyState>{t("empty")}</EmptyState>;
  return (
    <ul className="space-y-3">
      {threads.map((thread) => (
        <ThreadCard key={thread.number} thread={thread} />
      ))}
    </ul>
  );
}

function ThreadCard({ thread }: { thread: SmsThread }) {
  const t = useTranslations("callcenter.sms");
  return (
    <li className="space-y-2 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{thread.patientName ?? t("unknownPatient")}</p>
          <p className="font-mono text-xs tabular-nums text-muted-foreground">{formatPhone(thread.number) ?? thread.number}</p>
        </div>
        {thread.needsAction && <Badge variant="warning">{t("reply")}</Badge>}
      </div>
      <div className="space-y-1.5">
        {thread.messages.map((m) => (
          <Bubble key={m.id} message={m} />
        ))}
      </div>
    </li>
  );
}

function Bubble({ message }: { message: SmsMessage }) {
  const t = useTranslations("callcenter.sms");
  const format = useFormatter();
  const mine = message.direction === "outbound";
  return (
    <div className={mine ? "ml-auto max-w-[80%] rounded-lg bg-primary/10 px-3 py-2" : "mr-auto max-w-[80%] rounded-lg bg-muted px-3 py-2"}>
      {message.body === null && message.source === "location" ? (
        <p className="flex items-center gap-1.5 text-sm text-foreground">
          <HugeiconsIcon icon={Location01Icon} className="size-3.5" />
          {t("location")}
        </p>
      ) : (
        <p className="whitespace-pre-wrap text-sm text-foreground">{message.body}</p>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
        {t(`author.${message.author}`)} · {format.dateTime(new Date(message.at), "dateAndTime")}
        {message.status === "failed" ? ` · ${t("failed")}` : ""}
      </p>
    </div>
  );
}
