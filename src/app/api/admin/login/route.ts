import { NextRequest, NextResponse } from "next/server";
import { createAdminToken, verifyPassword } from "@/lib/adminAuth";
import { prisma } from "@/lib/db";
import { checkRateLimit, resetRateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/requestIp";

// Browser vendors may cap max cookie lifetime, but this keeps sessions persistent.
const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365 * 10;

// The login accepts a shared password, so an unthrottled endpoint lets an
// attacker guess it at full speed. Limit attempts per client IP. A successful
// login clears the counter, so a correct password is never blocked by earlier
// typos.
const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_RATE_LIMIT_ERROR =
  "Твърде много опити за вход. Опитайте отново след 15 минути.";

export async function POST(request: NextRequest) {
  const rateLimitKey = `admin-login:${getClientIp(request)}`;
  const rateLimit = checkRateLimit(rateLimitKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: LOGIN_RATE_LIMIT_ERROR },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { password } = (body ?? {}) as { password?: unknown };
    const inputPassword = String(password ?? "");

    if (!inputPassword) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        password: true,
        roles: true,
      },
    });

    const matchedUser = users.find((user) => verifyPassword(inputPassword, user.password));
    if (!matchedUser) {
      // Transitional fallback: keep current single-password flow if users are not seeded yet.
      if (users.length === 0 && inputPassword === process.env.ADMIN_PASSWORD) {
        const token = await createAdminToken({
          userId: "env-admin",
          roles: ["admin", "coach"],
          defaultClubId: null,
        });

        resetRateLimit(rateLimitKey);
        const response = NextResponse.json({ success: true });
        response.cookies.set({
          name: "admin_session",
          value: token,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
        });
        return response;
      }

      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }

    const token = await createAdminToken({
      userId: matchedUser.id,
      roles: matchedUser.roles,
      defaultClubId: null,
    });

    resetRateLimit(rateLimitKey);
    const response = NextResponse.json({ success: true });

    response.cookies.set({
      name: "admin_session",
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    console.error("Admin login error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
