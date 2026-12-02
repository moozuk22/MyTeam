import { afterEach, expect, it, vi } from "vitest";
import { loadBugReports } from "./loadBugReports";

afterEach(() => vi.unstubAllGlobals());

it.each([
  [401, "Сесията ви е изтекла"],
  [403, "Само администраторите"],
  [500, "не могат да бъдат заредени"],
])("explains a %s response instead of showing an empty list", async (status, message) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status })));
  await expect(loadBugReports(new AbortController().signal)).rejects.toThrow(message);
});

it("rejects an invalid successful response", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({})));
  await expect(loadBugReports(new AbortController().signal)).rejects.toThrow("невалиден отговор");
});

it("loads the latest reports with an abort signal and no cached response", async () => {
  const body = { items: [], total: 0, statusCounts: { new: 0 } };
  const fetchMock = vi.fn().mockResolvedValue(Response.json(body));
  vi.stubGlobal("fetch", fetchMock);
  const signal = new AbortController().signal;
  expect(await loadBugReports(signal)).toEqual(body);
  expect(fetchMock).toHaveBeenCalledWith("/api/admin/bug-reports?page=1&sort=newest", { cache: "no-store", signal });
});
