import { describe, expect, it } from "vitest";
import type { NextRequest } from "next/server";
import { getClientIp } from "./requestIp";

function requestWith(headers: Record<string, string>): NextRequest {
  return { headers: new Headers(headers) } as unknown as NextRequest;
}

describe("getClientIp", () => {
  it("reads the first address of X-Forwarded-For", () => {
    const request = requestWith({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
    expect(getClientIp(request)).toBe("203.0.113.7");
  });

  it("falls back to X-Real-IP", () => {
    const request = requestWith({ "x-real-ip": "198.51.100.4" });
    expect(getClientIp(request)).toBe("198.51.100.4");
  });

  it("prefers X-Forwarded-For over X-Real-IP", () => {
    const request = requestWith({
      "x-forwarded-for": "203.0.113.7",
      "x-real-ip": "198.51.100.4",
    });
    expect(getClientIp(request)).toBe("203.0.113.7");
  });

  it("returns a fixed label when no address header is present", () => {
    expect(getClientIp(requestWith({}))).toBe("unknown");
  });

  it("ignores an empty X-Forwarded-For and uses X-Real-IP", () => {
    const request = requestWith({ "x-forwarded-for": "", "x-real-ip": "198.51.100.4" });
    expect(getClientIp(request)).toBe("198.51.100.4");
  });
});
