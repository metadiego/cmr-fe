import { redirect } from "next/navigation";

// The day views (Classic, New) are gone (docs/specs/app-wide-look.md): an old link or bookmark lands on
// the booked list of that day, in the clinic it named (`?centro=`).
export default async function OldDayPage({
  params,
  searchParams,
}: {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ centro?: string | string[] }>;
}) {
  const { date } = await params;
  const { centro } = await searchParams;
  const q = new URLSearchParams({ date });
  if (typeof centro === "string" && centro) q.set("centro", centro);
  redirect(`/scheduling/booked?${q}`);
}
