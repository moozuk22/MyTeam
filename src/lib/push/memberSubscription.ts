import { getCompatiblePushSubscription } from "./browser";

export async function reconcileMemberPushSubscription<T extends { endpoint: string }>(
  operations: {
    read: () => Promise<T | null>;
    isActive: (endpoint: string) => Promise<boolean>;
    subscribe: () => Promise<T>;
    save: (subscription: T) => Promise<void>;
  },
  permissionGranted: boolean,
  previousEndpoint: string | null,
): Promise<string | null> {
  if (!permissionGranted) return null;

  const current = await operations.read();
  if (current && await operations.isActive(current.endpoint)) {
    return current.endpoint;
  }

  if (!previousEndpoint || current?.endpoint === previousEndpoint) {
    return null;
  }

  const replacement = current ?? await operations.subscribe();
  await operations.save(replacement);
  return replacement.endpoint;
}

export function readMemberPushEndpoint(memberId: string): string | null {
  try {
    return localStorage.getItem(`member-push:${memberId}`);
  } catch {
    return null;
  }
}

export function rememberMemberPushEndpoint(memberId: string, endpoint: string | null) {
  try {
    const key = `member-push:${memberId}`;
    localStorage.setItem(key, endpoint ?? "");
  } catch {
    // The browser can block local storage.
  }
}

export async function withMemberPushLock(operation: () => Promise<void>): Promise<void> {
  await (navigator.locks?.request("myteam-member-push", operation) ?? operation());
}

export async function subscribeMemberBrowser(
  registration: ServiceWorkerRegistration,
  signal?: AbortSignal,
) {
  const response = await fetch("/api/push/public-key", { cache: "no-store", signal });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(
      typeof payload.error === "string" ? payload.error : "Missing VAPID server configuration.",
    );
  }

  const { publicKey } = (await response.json()) as { publicKey: string };
  signal?.throwIfAborted();
  return await getCompatiblePushSubscription(registration, publicKey);
}

export async function saveMemberBrowserSubscription(
  url: string,
  subscription: PushSubscription,
) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(
      typeof payload.error === "string" ? payload.error : "Failed to enable push notifications.",
    );
  }
}
