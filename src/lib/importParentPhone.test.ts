import { describe, it, expect, vi } from "vitest";
import { reconcileImportedParentPhone } from "./importParentPhone";

describe("import parent phone reconciliation", () => {
  function setup(phone: string | null, count = 1) {
    const tx = { player: { findMany: vi.fn().mockResolvedValue(Array.from({ length: count }, () => ({ id: "player", fullName: "Иван Петров", parentPhone: phone }))), updateMany: vi.fn().mockResolvedValue({ count: 1 }) }, adminNotification: { upsert: vi.fn() } };
    return tx;
  }
  it("fills a missing number without replacing other player fields", async () => {
    const tx = setup(null);
    expect(await reconcileImportedParentPhone(tx as never, "club", "Иван Петров", new Date("2014-11-05"), "0888123456")).toBe(true);
    expect(tx.player.updateMany).toHaveBeenCalledWith({ where: { id: "player", clubId: "club", parentPhone: null }, data: { parentPhone: "0888123456" } });
    expect(tx.adminNotification.upsert).not.toHaveBeenCalled();
  });
  it("preserves a conflicting number and identifies the player in a deduplicated notification", async () => {
    const tx = setup("0888999999");
    await reconcileImportedParentPhone(tx as never, "club", "Иван Петров", new Date("2014-11-05"), "0888123456");
    expect(tx.player.updateMany).not.toHaveBeenCalled();
    expect(tx.adminNotification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ clubId: "club", playerId: "player", body: expect.stringContaining("Иван Петров") }) }));
  });
  it("treats Bulgarian local and international formatting as equal", async () => {
    const tx = setup("+359 888 123 456");
    await reconcileImportedParentPhone(tx as never, "club", "Иван Петров", new Date("2014-11-05"), "0888123456");
    expect(tx.adminNotification.upsert).not.toHaveBeenCalled();
  });
  it("rejects ambiguous matches", async () => {
    const tx = setup(null, 2);
    await expect(reconcileImportedParentPhone(tx as never, "club", "Иван Петров", null, "0888123456")).rejects.toThrow();
    expect(tx.player.updateMany).not.toHaveBeenCalled();
  });
  it("scopes matching to club and birth date and reports genuinely new players", async () => {
    const tx = setup(null, 0);
    expect(await reconcileImportedParentPhone(tx as never, "club", "Иван Петров", null, null)).toBe(false);
    expect(tx.player.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { clubId: "club", fullName: { equals: "Иван Петров", mode: "insensitive" }, birthDate: null }, take: 2 }));
  });
  it("leaves existing numbers untouched when no phone was supplied", async () => {
    const tx = setup("0888999999");
    expect(await reconcileImportedParentPhone(tx as never, "club", "Иван Петров", null, null)).toBe(true);
    expect(tx.player.updateMany).not.toHaveBeenCalled();
    expect(tx.adminNotification.upsert).not.toHaveBeenCalled();
  });
  it("does not overwrite a phone changed concurrently", async () => {
    const tx = setup(null);
    tx.player.updateMany.mockResolvedValue({ count: 0 });
    await expect(reconcileImportedParentPhone(tx as never, "club", "Иван Петров", null, "0888123456")).rejects.toThrow();
  });

});
