// Pure helpers of the «Franjas horarias» tab (resources config): the day's half-hour options, where a
// window sits on the day line, how its stations split, and what the editor is missing. Tested in
// time-windows.test.ts.

const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const toHhmm = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export const DEFAULT_DAY = { opensAt: "07:00", closesAt: "17:00" };

/** Every half hour from opening to closing, both included ("07:00" … "17:00"). */
export function halfHourOptions(opensAt: string | null | undefined, closesAt: string | null | undefined): string[] {
  const from = toMin(opensAt || DEFAULT_DAY.opensAt);
  const to = toMin(closesAt || DEFAULT_DAY.closesAt);
  const out: string[] = [];
  for (let m = Math.ceil(from / 30) * 30; m <= to; m += 30) out.push(toHhmm(m));
  return out;
}

/** Left offset and width of a window on the day line, in % of opening → closing (clamped to the day). */
export function dayLineBlock(opensAt: string, closesAt: string, startsAt: string, endsAt: string): { left: number; width: number } {
  const o = toMin(opensAt);
  const span = Math.max(1, toMin(closesAt) - o);
  const s = Math.min(Math.max(toMin(startsAt), o), o + span);
  const e = Math.min(Math.max(toMin(endsAt), o), o + span);
  return { left: ((s - o) / span) * 100, width: (Math.max(0, e - s) / span) * 100 };
}

/** The hour marks of the day line: every whole hour from opening to closing. */
export function dayLineHours(opensAt: string, closesAt: string): string[] {
  const out: string[] = [];
  for (let m = Math.ceil(toMin(opensAt) / 60) * 60; m <= toMin(closesAt); m += 60) out.push(toHhmm(m));
  return out;
}

/** How a window's stations split: total (its own or the resource's), for therapy, held for new patients. */
export function windowStations(capacity: number | null, reserved: number, resourceCapacity: number): { total: number; therapy: number; held: number } {
  const total = capacity ?? resourceCapacity;
  const held = Math.max(0, reserved || 0);
  return { total, therapy: Math.max(0, total - held), held };
}

export type TimeWindowForm = {
  name: string;
  weekdays: number[];
  startsAt: string;
  endsAt: string;
  capacity: string;
  reserved: string;
  maxAreas: string;
  /** Call-center cap; "" = no cap. */
  bookerCap: string;
};

/** Required fields still empty, in on-screen order (labels resolved by the caller). */
export function timeWindowMissing(f: TimeWindowForm): ("name" | "startsAt" | "endsAt")[] {
  const out: ("name" | "startsAt" | "endsAt")[] = [];
  if (!f.name.trim()) out.push("name");
  if (!f.startsAt) out.push("startsAt");
  if (!f.endsAt) out.push("endsAt");
  return out;
}

const wholeOrEmpty = (v: string) => v.trim() === "" || /^\d+$/.test(v.trim());

/** Filled but invalid: the same labelKeys the BE answers with, so the screen says it before saving. */
export function timeWindowInvalid(f: TimeWindowForm, resourceCapacity: number): string | null {
  if (f.startsAt && f.endsAt && toMin(f.endsAt) <= toMin(f.startsAt)) return "resources.timeWindow.badRange";
  if (!wholeOrEmpty(f.capacity) || !wholeOrEmpty(f.reserved) || !wholeOrEmpty(f.maxAreas) || !wholeOrEmpty(f.bookerCap)) return "resources.timeWindow.wholeNumbers";
  if (f.maxAreas.trim() !== "" && Number(f.maxAreas) < 1) return "resources.timeWindow.wholeNumbers";
  const total = f.capacity.trim() === "" ? resourceCapacity : Number(f.capacity);
  if (Number(f.reserved || 0) > total) return "resources.timeWindow.reservedOverCapacity";
  return null;
}

/** The body for POST/PUT: empty numbers become null (no limit), no days = every day. */
export function timeWindowBody(f: TimeWindowForm, resourceId: string) {
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  return {
    resourceId,
    name: f.name.trim(),
    weekdays: f.weekdays.length === 0 || f.weekdays.length === 7 ? null : [...f.weekdays].sort((a, b) => a - b),
    startsAt: f.startsAt,
    endsAt: f.endsAt,
    capacity: num(f.capacity),
    maxAreasPerPatient: num(f.maxAreas),
    reservedForNewPatients: Number(f.reserved || 0),
    limitedBookerCap: num(f.bookerCap),
  };
}
