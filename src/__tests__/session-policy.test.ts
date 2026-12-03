import { describe, expect, it, vi } from "vitest";
import { describeDevice, hashSessionIdentifier, validateAndTouchUserAuthSession } from "@/lib/auth/session-registry";
import { getSessionLifetime, hasRecentAuthentication } from "@/lib/auth/session-policy";

const { findSession } = vi.hoisted(() => ({ findSession: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { userAuthSession: { findUnique: findSession } } }));

describe("security session policy", () => {
  it("uses shorter administrator absolute and idle lifetimes", () => {
    expect(getSessionLifetime("ADMIN").absoluteMs).toBeLessThan(getSessionLifetime("TEACHER").absoluteMs);
    expect(getSessionLifetime("ADMIN").idleMs).toBeLessThan(getSessionLifetime("TEACHER").idleMs);
  });

  it("enforces a bounded recent-authentication window", () => {
    expect(hasRecentAuthentication(1_000, 1_000 + 9 * 60_000)).toBe(true);
    expect(hasRecentAuthentication(1_000, 1_000 + 11 * 60_000)).toBe(false);
  });

  it("hashes session identifiers and reduces user agents to a safe label", () => {
    expect(hashSessionIdentifier("secret-session-id")).not.toContain("secret-session-id");
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0) Chrome/120.0")).toBe("Chrome on Windows");
  });

  it("rejects sessions created through the retired credential provider", async () => {
    const now = new Date();
    findSession.mockResolvedValueOnce({
      id: "old-session", userId: "user-1", authMethod: "passkey", revokedAt: null,
      absoluteExpiresAt: new Date(now.getTime() + 60_000), idleExpiresAt: new Date(now.getTime() + 60_000), lastSeenAt: now,
    });
    expect(await validateAndTouchUserAuthSession({ userId: "user-1", rawSessionId: "old-token", now })).toBeNull();
  });
});
