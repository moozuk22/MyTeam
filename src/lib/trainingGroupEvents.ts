/**
 * Live changes of the training groups and coach groups of one club (server-sent events).
 * The event has only a type and a time. The page loads the lists again from the usual APIs,
 * which do the access checks.
 */
export type TrainingGroupEvent = { type: "training-groups-changed"; timestamp: number };

type TrainingGroupSubscriber = (event: TrainingGroupEvent) => void;

const subscribersByClubId = new Map<string, Set<TrainingGroupSubscriber>>();

export function subscribeTrainingGroupEvents(clubId: string, subscriber: TrainingGroupSubscriber) {
  let set = subscribersByClubId.get(clubId);
  if (!set) {
    set = new Set();
    subscribersByClubId.set(clubId, set);
  }
  set.add(subscriber);
  return () => {
    const current = subscribersByClubId.get(clubId);
    if (!current) return;
    current.delete(subscriber);
    if (current.size === 0) subscribersByClubId.delete(clubId);
  };
}

/** Call after the write is committed, outside the transaction. Never throws. */
export function publishTrainingGroupsChanged(clubId: string) {
  const set = subscribersByClubId.get(clubId);
  if (!set?.size) return;
  const event: TrainingGroupEvent = { type: "training-groups-changed", timestamp: Date.now() };
  for (const subscriber of set) {
    try {
      subscriber(event);
    } catch (error) {
      console.error("Training group event subscriber error:", error);
    }
  }
}
