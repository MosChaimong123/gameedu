import { beforeEach, describe, expect, it, vi } from "vitest";

const mockResolveAuthSecret = vi.fn();
const mockEncodeOAuthRoleIntent = vi.fn();
const mockConsumeRateLimitWithStore = vi.fn();

vi.mock("@/lib/env", () => ({
  resolveAuthSecret: mockResolveAuthSecret,
}));

vi.mock("@/lib/auth/oauth-role-intent-cookie", () => ({
  OAUTH_ROLE_INTENT_COOKIE: "gamedu_oauth_role_intent",
  encodeOAuthRoleIntent: mockEncodeOAuthRoleIntent,
}));

vi.mock("@/lib/security/rate-limit", () => ({
  consumeRateLimitWithStore: mockConsumeRateLimitWithStore,
  getRequestClientIdentifier: () => "test-client",
  createRateLimitResponse: () => Response.json({ error: { code: "RATE_LIMITED" } }, { status: 429 }),
}));

describe("oauth intent route POST", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveAuthSecret.mockReturnValue("test-secret");
    mockEncodeOAuthRoleIntent.mockReturnValue("signed-intent");
    mockConsumeRateLimitWithStore.mockResolvedValue({ allowed: true, retryAfterSeconds: 60 });
  });

  it("rejects invalid payloads with a structured error", async () => {
    const { POST } = await import("@/app/api/auth/oauth-intent/route");

    const response = await POST(
      new Request("http://localhost:3000/api/auth/oauth-intent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "ADMIN" }),
      })
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      error: {
        code: "INVALID_PAYLOAD",
        message: "Invalid signup or login intent",
      },
    });
    expect(mockEncodeOAuthRoleIntent).not.toHaveBeenCalled();
  });

  it("returns internal error when auth secret is unavailable", async () => {
    mockResolveAuthSecret.mockReturnValue("");
    const { POST } = await import("@/app/api/auth/oauth-intent/route");

    const response = await POST(
      new Request("http://localhost:3000/api/auth/oauth-intent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "TEACHER" }),
      })
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Auth not configured",
      },
    });
  });

  it("sets the signed role intent cookie on success", async () => {
    const { POST } = await import("@/app/api/auth/oauth-intent/route");

    const response = await POST(
      new Request("http://localhost:3000/api/auth/oauth-intent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "STUDENT" }),
      })
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(mockEncodeOAuthRoleIntent).toHaveBeenCalledWith("STUDENT", "test-secret", "login");
    expect(response.headers.get("set-cookie")).toContain("gamedu_oauth_role_intent=signed-intent");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=600");
  });

  it("signs a distinct signup intent", async () => {
    const { POST } = await import("@/app/api/auth/oauth-intent/route");
    const response = await POST(new Request("http://localhost:3000/api/auth/oauth-intent", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: "TEACHER", mode: "signup" }),
    }));
    expect(response.status).toBe(200);
    expect(mockEncodeOAuthRoleIntent).toHaveBeenCalledWith("TEACHER", "test-secret", "signup");
  });
});
