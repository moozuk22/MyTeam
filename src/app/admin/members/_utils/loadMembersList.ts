import type { createRequestGate } from "@/lib/requestGate";
import type { Member } from "../_types/members-page-types";
import { normalizeMember } from "./members-page-utils";

/**
 * Loads the members list of a club and coach-group view. A late response for another view, or
 * one older than an applied response, does not replace the list (see createRequestGate).
 * `background`: a live update. It aborts an earlier live update.
 */
export async function loadMembersList({
  clubId,
  coachGroupId,
  gate,
  currentScope,
  setMembers,
  background = false,
  fetchImpl = fetch,
}: {
  clubId: string;
  coachGroupId: string;
  gate: ReturnType<typeof createRequestGate>;
  /** The view that the page shows now, as `clubId|coachGroupId`. */
  currentScope: () => string;
  setMembers: (members: Member[]) => void;
  background?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const request = gate.start(`${clubId}|${coachGroupId}`, { background });
  try {
    const params = new URLSearchParams();
    if (clubId) params.set("clubId", clubId);
    if (coachGroupId) params.set("coachGroupId", coachGroupId);
    const endpoint = params.toString() ? `/api/admin/members?${params.toString()}` : "/api/admin/members";
    const response = await fetchImpl(endpoint, { cache: "no-store", signal: request.signal });
    if (!response.ok) return;
    const data: unknown = await response.json();
    const rawItems = Array.isArray(data) ? data : [];
    const normalized: Member[] = rawItems.map((item) => normalizeMember(item));
    if (request.apply(currentScope())) setMembers(normalized);
  } catch (error) {
    if (request.signal?.aborted) return;
    console.error("Error refreshing members list:", error);
  }
}
