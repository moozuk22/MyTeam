import type { BugReportListResponse } from "@/app/admin/bug-reports/types";

export async function loadBugReports(signal: AbortSignal): Promise<BugReportListResponse> {
  const response = await fetch("/api/admin/bug-reports?page=1&sort=newest", { cache: "no-store", signal });
  if (response.status === 401) throw new Error("Сесията ви е изтекла. Влезте отново в профила си.");
  if (response.status === 403) throw new Error("Само администраторите на MyTeam имат достъп до сигналите.");
  if (!response.ok) throw new Error("Сигналите не могат да бъдат заредени в момента. Опитайте отново.");
  const body = await response.json();
  if (!Array.isArray(body?.items) || !body?.statusCounts || typeof body.total !== "number") {
    throw new Error("Получен е невалиден отговор. Презаредете страницата и опитайте отново.");
  }
  return body;
}
