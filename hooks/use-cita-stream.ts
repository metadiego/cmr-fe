"use client";

import * as React from "react";

import { subscribeCitas, type CitaStreamEvent } from "@/lib/api/citas-stream";
import { eventRefreshes, type RefreshCause } from "@/lib/api/live-refresh";
import { classifyStreamFailure, type StreamFailure } from "@/lib/api/stream-retry";

const isVisible = () => document.visibilityState === "visible";

// Subscribes to the citas SSE stream for a scope and calls onInvalidate
// (debounced) whenever something changes — so every open window refreshes live.
// Reconnects with backoff and resumes via Last-Event-ID. Returns { live } plus
// `failure`: why the loop gave up, so a screen can say "pick a center" instead of
// pretending the stream is merely offline.
// A HIDDEN tab does not reload on events: it catches up once when seen (onEvent still runs).
//   centroId: string → that clinic; null → combined (all permitted).
export function useCitaStream(opts: {
  centroId?: string | null;
  enabled?: boolean;
  entidad?: string; // only react to events of this entity (cita|sesion|…)
  ignoreEntities?: ReadonlySet<string>; // events that never reload this screen (onEvent still gets them)
  whileHidden?: boolean; // keep reloading in a hidden tab (a screen that sounds an alarm)
  onInvalidate: (cause: RefreshCause) => void;
  onEvent?: (e: CitaStreamEvent) => void;
  debounceMs?: number;
  pollMs?: number; // safety-net refetch interval while NOT live (SSE down)
  path?: string; // another SSE bus with the same framing (default: the board bus)
}): { live: boolean; failure: StreamFailure | null } {
  const { centroId, enabled = true, debounceMs = 400, pollMs = 20000, path } = opts;
  const [live, setLive] = React.useState(false);
  const [failure, setFailure] = React.useState<StreamFailure | null>(null);

  // Keep callbacks current without re-subscribing on every render.
  const cbRef = React.useRef(opts);
  React.useEffect(() => {
    cbRef.current = opts;
  });
  const liveRef = React.useRef(live);
  React.useEffect(() => {
    liveRef.current = live;
  }, [live]);
  // Once the stream loop gives up for a non-retryable reason (401/403/409 — a dead session or no
  // active center), the safety-net poll must STOP too: refetching the four REST routes every 20s
  // with the same dead credential is exactly the loop that logged ~46k UNAUTHORIZED over 12 days
  // from a single forgotten tab. Handoff el-tablero-se-pide-de-una-vez.
  const failureRef = React.useRef(failure);
  React.useEffect(() => {
    failureRef.current = failure;
  }, [failure]);

  // Self-heal: refetch when the tab regains focus or the network comes back
  // (a crashed/slept connection may have missed events). And while the SSE is
  // down, poll as a safety net so the board never sits silently stale.
  React.useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      // Coming back to the tab tries ONE recovery refetch even after a failure (the session may have
      // been renewed elsewhere); the interval below is what must never loop.
      if (document.visibilityState === "visible") cbRef.current.onInvalidate("recovery");
    };
    const onOnline = () => cbRef.current.onInvalidate("recovery");
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const poll = setInterval(() => {
      // A) nobody watches a hidden tab — the 3am polling was forgotten tabs; B) a dead session never
      // heals by retrying. Only poll a VISIBLE tab whose stream is merely offline (no hard failure).
      if (document.visibilityState !== "visible") return;
      if (failureRef.current) return;
      if (!liveRef.current) cbRef.current.onInvalidate("recovery");
    }, pollMs);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      clearInterval(poll);
    };
  }, [enabled, pollMs]);

  React.useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let stopped = false;
    let lastId: string | undefined;
    let debounceT: ReturnType<typeof setTimeout> | null = null;
    let backoff = 1000;

    const scheduleInvalidate = () => {
      if (debounceT) clearTimeout(debounceT);
      debounceT = setTimeout(() => {
        // Hidden meanwhile: coming back to the tab reloads it.
        if (isVisible() || cbRef.current.whileHidden) cbRef.current.onInvalidate("event");
      }, debounceMs);
    };

    const run = async () => {
      while (!stopped) {
        try {
          await subscribeCitas({
            path,
            centroId,
            lastEventId: lastId,
            signal: controller.signal,
            onOpen: () => {
              backoff = 1000;
              setLive(true);
              setFailure(null); // connected ⇒ there is nothing left to explain
            },
            onId: (id) => {
              lastId = id;
            },
            onEvent: (e) => {
              // Single bus for all verticals → ignore events of other entities.
              if (cbRef.current.entidad && e.entity !== cbRef.current.entidad) return;
              cbRef.current.onEvent?.(e);
              const { ignoreEntities: ignore, whileHidden } = cbRef.current;
              if (eventRefreshes(e, { ignore, whileHidden, visible: isVisible() })) scheduleInvalidate();
            },
          });
        } catch (err) {
          if (stopped || controller.signal.aborted) break;
          // Only a transport blip or a 5xx is worth reconnecting for. Anything the client
          // itself caused — no session, no permission, no active center — repeats for ever:
          // that is how /tablero/stream once logged ~4 UNAUTHORIZED/min per tab.
          const e = err as { status?: number; code?: string } | null;
          const f = classifyStreamFailure(e?.status, e?.code);
          if (!f.retryable) {
            setLive(false);
            setFailure(f);
            break;
          }
        }
        setLive(false);
        if (stopped) break;
        await new Promise((r) => setTimeout(r, backoff));
        backoff = Math.min(backoff * 2, 15000);
      }
    };
    void run();

    return () => {
      stopped = true;
      controller.abort();
      if (debounceT) clearTimeout(debounceT);
      setLive(false);
      // The center changed (or the stream was switched off): the old reason describes nothing now.
      setFailure(null);
    };
  }, [centroId, enabled, debounceMs, path]);

  return { live, failure };
}
