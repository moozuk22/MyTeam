import { describe, expect, it, vi } from "vitest";
import { reconcileMemberPushSubscription } from "./memberSubscription";

const original = { endpoint: "https://push.example/original" };
const replacement = { endpoint: "https://push.example/replacement" };

function setup(subscription = original as typeof original | null) {
  return {
    read: vi.fn().mockResolvedValue(subscription),
    isActive: vi.fn().mockResolvedValue(false),
    subscribe: vi.fn().mockResolvedValue(replacement),
    save: vi.fn().mockResolvedValue(undefined),
  };
}

describe("member push subscription status", () => {
  it("reports a status request failure separately from disabled", async () => {
    const operations = setup();
    operations.isActive.mockRejectedValue(new Error("offline"));
    await expect(reconcileMemberPushSubscription(operations, true, original.endpoint))
      .rejects.toThrow("offline");
    expect(operations.save).not.toHaveBeenCalled();
  });

  it("saves a replacement for a profile that previously opted in", async () => {
    const operations = setup(replacement);
    await expect(reconcileMemberPushSubscription(operations, true, original.endpoint))
      .resolves.toBe(replacement.endpoint);
    expect(operations.save).toHaveBeenCalledWith(replacement);
    expect(operations.subscribe).not.toHaveBeenCalled();
  });

  it("allows a failed replacement save to be retried", async () => {
    const operations = setup(replacement);
    operations.save.mockRejectedValueOnce(new Error("offline"));
    await expect(reconcileMemberPushSubscription(operations, true, original.endpoint))
      .rejects.toThrow("offline");
    await expect(reconcileMemberPushSubscription(operations, true, original.endpoint))
      .resolves.toBe(replacement.endpoint);
    expect(operations.save).toHaveBeenCalledTimes(2);
  });

  it("recreates a missing subscription when permission is still granted", async () => {
    const operations = setup(null);
    await expect(reconcileMemberPushSubscription(operations, true, original.endpoint))
      .resolves.toBe(replacement.endpoint);
    expect(operations.subscribe).toHaveBeenCalledOnce();
    expect(operations.save).toHaveBeenCalledWith(replacement);
  });

  it("does not restore a subscription after permission is lost", async () => {
    const operations = setup(null);
    await expect(reconcileMemberPushSubscription(operations, false, original.endpoint))
      .resolves.toBeNull();
    expect(operations.read).not.toHaveBeenCalled();
    expect(operations.subscribe).not.toHaveBeenCalled();
  });

  it("does not enroll another profile or reactivate the same rejected endpoint", async () => {
    const operations = setup();
    await expect(reconcileMemberPushSubscription(operations, true, null)).resolves.toBeNull();
    await expect(reconcileMemberPushSubscription(operations, true, original.endpoint))
      .resolves.toBeNull();
    expect(operations.save).not.toHaveBeenCalled();
  });

  it("recognizes an existing active subscription without saving it again", async () => {
    const operations = setup();
    operations.isActive.mockResolvedValue(true);
    await expect(reconcileMemberPushSubscription(operations, true, null))
      .resolves.toBe(original.endpoint);
    expect(operations.save).not.toHaveBeenCalled();
  });
});
