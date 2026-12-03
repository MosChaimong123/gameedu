import { describe, expect, it, vi } from "vitest";

const mockLogAuditEvent = vi.fn();
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: mockLogAuditEvent }));

describe("retired password signup endpoint", () => {
  it("returns 410 and does not accept a password signup payload", async () => {
    const { POST } = await import("@/app/api/register/route");
    const response = await POST();
    expect(response.status).toBe(410);
    expect(await response.json()).toMatchObject({ error: { code: "REGISTRATION_DISABLED" } });
    expect(mockLogAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: "auth.register.denied",
      reason: "password_signup_retired",
    }));
  });
});
