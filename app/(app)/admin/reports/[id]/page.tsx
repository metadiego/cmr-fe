import { IssueReportDetail } from "@/components/issue-reports/issue-report-detail";

// One report, on its own page (owner, 28-dec-2026: not a drawer). Outside (tabs) so the admin tabs do
// not wrap it; the top bar links back to the list.
export default async function IssueReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IssueReportDetail key={id} id={id} />;
}
