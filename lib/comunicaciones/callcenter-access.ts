// cmr-be be#910 (one call center): a person who holds the call-center key in NO center gets
// 403 { labelKey: "callcenter.no_access" } instead of an empty list. Duck-typed on purpose: it takes
// the ApiError the client throws without importing the client (which needs the browser env).
export function isCallCenterNoAccess(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { labelKey?: unknown }).labelKey === "callcenter.no_access"
  )
}
