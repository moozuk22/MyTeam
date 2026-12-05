import { Prisma } from "@prisma/client";

export const CONCURRENT_CHANGE_ERROR = "Данните се промениха едновременно с друга промяна. Опитайте отново.";

/**
 * True when PostgreSQL stopped the transaction because of another transaction:
 * a deadlock (40P01) or a serialization failure (40001). Model writes report it as P2034,
 * raw queries as P2010 with the PostgreSQL code in `meta.code`.
 */
export function isConcurrentChangeError(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034") return true;
  const code = (error.meta as { code?: unknown } | undefined)?.code;
  return error.code === "P2010" && (code === "40P01" || code === "40001");
}
