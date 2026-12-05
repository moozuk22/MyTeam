import { expect, it } from "vitest";
import { permanentDeleteResult } from "./permanentDeleteResult";

it.each([
  [200, {}, "removed"],
  [404, { code: "missing" }, "removed"],
  [404, {}, "refused"],
  [404, { error: "Not Found" }, "refused"],
  [409, { code: "history" }, "history"],
  [409, { code: "active" }, "active"],
  [409, { error: "retry" }, "failed"],
  [500, {}, "failed"],
  [403, { error: "Нямате достъп до този клуб." }, "refused"],
  [400, {}, "refused"],
] as const)("maps status %i with %o to %s", (status, data, expected) => {
  expect(permanentDeleteResult(status, data)).toBe(expected);
});
