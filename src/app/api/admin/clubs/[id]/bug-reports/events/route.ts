import { NextRequest } from "next/server";
import { subscribeClubBugReportEvents } from "@/lib/bugReportEvents";
import { resolveClubBugReportScope } from "../access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-sent events for "Сигнали от екипа" on the club page. The access rules are the same as
 * for the list. The page gets only the changes in its scope: the group, or the club-level reports.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await resolveClubBugReportScope(request, id, request.nextUrl.searchParams.get("coachGroupId"));
  if ("denied" in access) return access.denied;
  const { clubId, coachGroupId } = access.scope;

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // The connection is already closed.
        }
      };

      send({ type: "connected", timestamp: Date.now() });

      const unsubscribe = subscribeClubBugReportEvents(clubId, coachGroupId, send);
      const keepAlive = setInterval(() => send({ type: "ping", timestamp: Date.now() }), 30000);

      request.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Ignore close errors after an abrupt disconnect.
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Connection: "keep-alive",
    },
  });
}
