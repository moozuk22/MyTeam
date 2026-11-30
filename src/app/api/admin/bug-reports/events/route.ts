import { NextRequest } from "next/server";
import { subscribeBugReportEvents } from "@/lib/bugReportEvents";
import { requirePlatformAdmin } from "../auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-sent events: the admin page fetches the list again when a report is added or changed. */
export async function GET(request: NextRequest) {
  const denied = await requirePlatformAdmin(request);
  if (denied) return denied;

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

      const unsubscribe = subscribeBugReportEvents(send);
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
