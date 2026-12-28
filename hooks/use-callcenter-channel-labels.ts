"use client";

import * as React from "react";

import { listCallcenterChannels } from "@/lib/api/callcenter";
import { channelLabelKeyMap } from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";

// The channel catalogue's CURRENT labelKey per `channel` value (handoff-canal-promo-futura.md): a
// call only carries the raw `channel`, which the BE keeps stable even when the line behind it is
// renamed, so callers must resolve through this map rather than interpolating
// `callcenter.channel.<channel>` by hand. Read-only reference data already fetched with no extra
// permission by the config/communications screens — loads once per mount; `null` while loading or on
// a fetch error, so callers fall back to the historical interpolated key (channelLabelKey's own
// fallback), never to a blank or thrown label.
export function useCallcenterChannelLabels(): Map<string, string> | null {
  const { state } = useResource(() => listCallcenterChannels(), []);
  return React.useMemo(() => (state.kind === "ok" ? channelLabelKeyMap(state.data) : null), [state]);
}
