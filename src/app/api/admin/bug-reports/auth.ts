import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/adminAuth";

/** Bug reports come from all clubs, so only platform admins can read or change them. */
export async function requirePlatformAdmin(request: NextRequest): Promise<NextResponse | null> {
  const token = request.cookies.get("admin_session")?.value;
  const session = token ? await verifyAdminToken(token) : null;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.roles.includes("admin")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
