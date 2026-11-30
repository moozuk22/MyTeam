"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ClubBugReportCounts = { active: number; resolved: number };

/** Counts for the "Сигнали от екипа" button. `null` while the first answer is pending or failed. */
export function useClubBugReportCount(clubId: string, coachGroupId: string, enabled: boolean) {
  const [counts, setCounts] = useState<ClubBugReportCounts | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled || !clubId) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const params = new URLSearchParams({ view: "count" });
    if (coachGroupId) params.set("coachGroupId", coachGroupId);
    try {
      const response = await fetch(`/api/admin/clubs/${encodeURIComponent(clubId)}/bug-reports?${params}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (response.ok && body?.counts) setCounts(body.counts as ClubBugReportCounts);
    } catch {
      // The button then shows no count. The dialog shows its own error.
    }
  }, [clubId, coachGroupId, enabled]);

  useEffect(() => {
    // Wait one tick, so a fast change of club or group sends one request.
    const timer = setTimeout(() => void refresh(), 0);
    return () => {
      clearTimeout(timer);
      controllerRef.current?.abort();
    };
  }, [refresh]);

  return { counts, setCounts, refresh };
}
