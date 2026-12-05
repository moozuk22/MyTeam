export type PermanentDeleteResult = "removed" | "history" | "active" | "failed";

// 404 means another request already deleted the player. Only a 409 without a code is a
// conflict with another change that a retry can fix; "history" and "active" stay refused.
export function permanentDeleteResult(status: number, data: unknown): PermanentDeleteResult {
  if (status === 404 || (status >= 200 && status < 300)) return "removed";
  const code = data && typeof data === "object" ? (data as { code?: unknown }).code : undefined;
  if (status === 409 && code === "history") return "history";
  if (status === 409 && code === "active") return "active";
  return "failed";
}
