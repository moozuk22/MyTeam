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
