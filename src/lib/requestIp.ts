import type { NextRequest } from "next/server";

// The app runs behind nginx, which sets X-Forwarded-For and X-Real-IP. Read the
// first address in X-Forwarded-For, which nginx appends as the real client
// address. Fall back to X-Real-IP, then to a fixed label when neither header is
// present, so a missing header groups into one bucket rather than bypassing the
// limit with an empty key.
export function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  return "unknown";
}
