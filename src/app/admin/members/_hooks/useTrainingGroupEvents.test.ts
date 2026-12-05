import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { connectTrainingGroupEvents } from "./useTrainingGroupEvents";

class FakeSource {
  onmessage: ((event: { data: string }) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(public url: string) {}
  close() { this.closed = true; }
  emit(payload: unknown) { this.onmessage?.({ data: JSON.stringify(payload) }); }
}

let source: FakeSource;
const open = (url: string) => (source = new FakeSource(url));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("waits about 300 ms after the last change, then loads once", () => {
  const onChange = vi.fn();
  connectTrainingGroupEvents("club 1", open, onChange);
  expect(source.url).toBe("/api/admin/clubs/club%201/training-groups/events");
  source.emit({ type: "connected" });
  source.emit({ type: "training-groups-changed" });
  vi.advanceTimersByTime(200);
  source.emit({ type: "training-groups-changed" });
  vi.advanceTimersByTime(299);
  expect(onChange).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(onChange).toHaveBeenCalledOnce();
});

it("ignores pings and bad data", () => {
  const onChange = vi.fn();
  connectTrainingGroupEvents("club", open, onChange);
  source.emit({ type: "ping" });
  source.onmessage?.({ data: "not json" });
  vi.advanceTimersByTime(1000);
  expect(onChange).not.toHaveBeenCalled();
});

it("loads once after a reconnect, because events can be lost", () => {
  const onChange = vi.fn();
  connectTrainingGroupEvents("club", open, onChange);
  source.onopen?.();
  vi.advanceTimersByTime(1000);
  expect(onChange).not.toHaveBeenCalled();
  source.onerror?.();
  source.onopen?.();
  vi.advanceTimersByTime(300);
  expect(onChange).toHaveBeenCalledOnce();
});

it("closes the stream and drops a pending load when the page closes", () => {
  const onChange = vi.fn();
  const close = connectTrainingGroupEvents("club", open, onChange);
  source.emit({ type: "training-groups-changed" });
  close();
  vi.advanceTimersByTime(1000);
  expect(source.closed).toBe(true);
  expect(onChange).not.toHaveBeenCalled();
});
