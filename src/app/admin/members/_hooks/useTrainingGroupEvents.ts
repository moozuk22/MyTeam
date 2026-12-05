"use client";

import { useEffect, useRef } from "react";

type EventSourceLike = {
  onmessage: ((event: { data: string }) => void) | null;
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  close: () => void;
};

/**
 * Opens the training-group event stream of a club. `onChange` runs about 300 ms after the last
 * change, and one time after a reconnect, because events can be lost while the connection is down.
 * Returns a function that closes the stream.
 */
export function connectTrainingGroupEvents(
  clubId: string,
  open: (url: string) => EventSourceLike,
  onChange: () => void,
) {
  const source = open(`/api/admin/clubs/${encodeURIComponent(clubId)}/training-groups/events`);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reconnecting = false;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onChange, 300);
  };
  source.onmessage = (event) => {
    let payload: { type?: unknown } | null = null;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    if (payload?.type === "training-groups-changed") schedule();
  };
  source.onopen = () => {
    if (reconnecting) schedule();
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
}

/** An event in this time after the user's own move or delete is probably the event of that change. */
export const OWN_CHANGE_WINDOW_MS = 3_000;

/**
 * What the page does with a change event. An open coach groups dialog keeps its list and shows a
 * notice, except for the event of the user's own change: then the lists load without the notice.
 */
export function groupChangeAction(dialogOpen: boolean, lastOwnChangeAt: number, now: number): "notice" | "load" {
  if (!dialogOpen) return "load";
  return now - lastOwnChangeAt < OWN_CHANGE_WINDOW_MS ? "load" : "notice";
}

/** Live changes of the training groups and coach groups of the club (server-sent events). */
export function useTrainingGroupEvents(clubId: string, enabled: boolean, onChange: () => void) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!enabled || !clubId) return;
    return connectTrainingGroupEvents(
      clubId,
      (url) => new EventSource(url, { withCredentials: true }) as unknown as EventSourceLike,
      () => onChangeRef.current(),
    );
  }, [clubId, enabled]);
}
