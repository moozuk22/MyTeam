export type PermanentDeleteResult = "removed" | "history" | "active" | "refused" | "failed";

// A 404 with code "missing" means another request already deleted the player. Only a 409 without a code (a conflict with
// another change) and a server error are "failed": a retry can fix them. Other refusals, such as a
// 403 for a player in another club, stay refused.
export function permanentDeleteResult(status: number, data: unknown): PermanentDeleteResult {
  const code = data && typeof data === "object" ? (data as { code?: unknown }).code : undefined;
  // Only a 404 with code "missing" means that the player does not exist (for example a proxy can also return 404).
  if ((status === 404 && code === "missing") || (status >= 200 && status < 300)) return "removed";
  if (status === 409 && code === "history") return "history";
  if (status === 409 && code === "active") return "active";
  if (status === 409 || status >= 500) return "failed";
  return "refused";
}
