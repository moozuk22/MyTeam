import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { prisma } from "@/lib/db";
import { canAccessTrainingClub } from "@/lib/exercise/access";
import { subscribeTrainingGroupEvents } from "@/lib/trainingGroupEvents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Server-sent events for the members page: the page loads the training groups and coach groups
 * again when another user moves a training group or deletes a coach group in this club.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = request.cookies.get("admin_session")?.value;
  const session = token ? await verifyAdminToken(token) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.roles.some((role) => role === "admin" || role === "coach")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id: clubId } = await params;
  if (!UUID_REGEX.test(clubId)) return NextResponse.json({ error: "Клубът не е намерен." }, { status: 404 });
  if (!canAccessTrainingClub(session, clubId)) return NextResponse.json({ error: "Нямате достъп до този клуб." }, { status: 403 });
  const club = await prisma.club.findUnique({ where: { id: clubId }, select: { id: true } });
  if (!club) return NextResponse.json({ error: "Клубът не е намерен." }, { status: 404 });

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

      const unsubscribe = subscribeTrainingGroupEvents(clubId, send);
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
