"use client";

import { useEffect, useRef } from "react";

/**
 * Live changes of the reports in one club scope (server-sent events).
 * `onChange` gets the IDs of the changed reports, about 300 ms after the last event.
 * After a lost connection, `missed` is true: events can be lost, so the page must load again.
 */
export function useClubBugReportEvents(
  clubId: string,
  coachGroupId: string,
  enabled: boolean,
  onChange: (change: { reportIds: string[]; missed: boolean }) => void,
) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!enabled || !clubId) return;
    const params = new URLSearchParams();
    if (coachGroupId) params.set("coachGroupId", coachGroupId);
    const query = params.toString();
    const source = new EventSource(
      `/api/admin/clubs/${encodeURIComponent(clubId)}/bug-reports/events${query ? `?${query}` : ""}`,
      { withCredentials: true },
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reportIds = new Set<string>();
    let missed = false;
    let reconnecting = false;

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const change = { reportIds: [...reportIds], missed };
        reportIds = new Set();
        missed = false;
        onChangeRef.current(change);
      }, 300);
    };

    source.onmessage = (event) => {
      let payload: { type?: unknown; reportId?: unknown } | null = null;
      try {
        payload = JSON.parse(event.data);
      } catch {
        return;
      }
      if (payload?.type !== "club-bug-report-changed" || typeof payload.reportId !== "string") return;
      reportIds.add(payload.reportId);
      schedule();
    };
    source.onopen = () => {
      if (reconnecting) {
        missed = true;
        schedule();
      }
      reconnecting = false;
    };
    source.onerror = () => {
      // The browser connects again by itself.
      reconnecting = true;
    };

    return () => {
      if (timer) clearTimeout(timer);
      source.close();
    };
  }, [clubId, coachGroupId, enabled]);
}
