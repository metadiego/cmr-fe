import type { SmsMessage } from "@/lib/api/callcenter-sms";

export type SmsThread = {
  number: string;
  patientName: string | null;
  /** Oldest first. */
  messages: SmsMessage[];
  last: SmsMessage;
  /** The person wrote last: nobody has answered yet. */
  needsAction: boolean;
};

/** One thread per number, the most recent conversation first, each thread read oldest to newest. */
export function groupSmsThreads(messages: readonly SmsMessage[]): SmsThread[] {
  const byNumber = new Map<string, SmsMessage[]>();
  for (const m of messages) {
    const list = byNumber.get(m.number);
    if (list) list.push(m);
    else byNumber.set(m.number, [m]);
  }
  return [...byNumber.entries()]
    .map(([number, list]) => {
      const sorted = [...list].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
      const last = sorted[sorted.length - 1];
      return {
        number,
        patientName: sorted.find((m) => m.patientName)?.patientName ?? null,
        messages: sorted,
        last,
        needsAction: last.author === "caller",
      };
    })
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
}
