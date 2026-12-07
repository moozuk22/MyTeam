import { beforeEach, describe, expect, it, vi } from "vitest";

type AllOperations = (input: { args: unknown; query: (args: unknown) => Promise<unknown> }) => Promise<unknown>;

const extension = vi.hoisted(() => ({ allOperations: undefined as AllOperations | undefined }));

vi.mock("@prisma/client", () => ({
  PrismaClient: class {
    $extends(definition: { query: { $allOperations: AllOperations } }) {
      extension.allOperations = definition.query.$allOperations;
      return {};
    }
  },
}));

import { withPrismaPoolRetry } from "./db";

const prismaError = (code: string) => Object.assign(new Error(code), { code });

function runQuery(query: (args: unknown) => Promise<unknown>) {
  if (!extension.allOperations) throw new Error("The Prisma extension was not registered.");
  return extension.allOperations({ args: {}, query });
}

describe("Prisma retries", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("does not retry a pool timeout in each query, so a full pool is not asked again", async () => {
    const query = vi.fn().mockRejectedValue(prismaError("P2024"));

    await expect(runQuery(query)).rejects.toMatchObject({ code: "P2024" });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("retries a lost database connection in each query", async () => {
    const query = vi.fn()
      .mockRejectedValueOnce(prismaError("P1001"))
      .mockRejectedValueOnce(prismaError("P1017"))
      .mockResolvedValue("rows");

    await expect(runQuery(query)).resolves.toBe("rows");
    expect(query).toHaveBeenCalledTimes(3);
  });

  it("does not retry other errors", async () => {
    const query = vi.fn().mockRejectedValue(prismaError("P2002"));

    await expect(runQuery(query)).rejects.toMatchObject({ code: "P2002" });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("keeps the explicit pool retry as the only retry layer for a pool timeout", async () => {
    const query = vi.fn().mockRejectedValue(prismaError("P2024"));

    await expect(withPrismaPoolRetry(() => runQuery(query), { delayMs: 1 })).rejects.toMatchObject({ code: "P2024" });
    // 3 attempts in total, not 3 × 3 from two nested retry layers.
    expect(query).toHaveBeenCalledTimes(3);
  });
});
