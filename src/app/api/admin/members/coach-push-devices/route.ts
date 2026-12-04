import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";
import { prisma, withPrismaPoolRetry } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.cookies.get("admin_session")?.value;
  const session = token ? await verifyAdminToken(token) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.roles.includes("admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const clubId = request.nextUrl.searchParams.get("clubId")?.trim();
  if (!clubId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clubId)) {
    return NextResponse.json({ error: "Невалиден клуб." }, { status: 400 });
  }

  try {
    const coaches = await withPrismaPoolRetry(() => prisma.coachGroup.findMany({
      where: { clubId },
      select: {
        id: true,
        name: true,
        _count: { select: { adminPushSubscriptions: { where: { clubId, isActive: true } } } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }));
    return NextResponse.json({
      coaches: coaches.map((coach) => ({
        id: coach.id,
        fullName: coach.name,
        activeDeviceCount: coach._count.adminPushSubscriptions,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to fetch coach push device counts:", error);
    return NextResponse.json({ error: "Неуспешно зареждане на устройствата." }, { status: 500 });
  }
}
