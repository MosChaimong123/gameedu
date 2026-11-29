import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockClassroomFindFirst = vi.fn();
const mockConnectionFindUnique = vi.fn();
const mockConnectionUpsert = vi.fn();
const mockDecodeState = vi.fn();
const mockExchangeCode = vi.fn();
const mockEncryptToken = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({
  db: {
    classroom: { findFirst: mockClassroomFindFirst },
    googleWorkspaceConnection: {
      findUnique: mockConnectionFindUnique,
      upsert: mockConnectionUpsert,
    },
  },
}));
vi.mock("@/lib/billing/resolve-public-url", () => ({
  resolvePublicAppOrigin: () => "https://www.teachplayedu.com",
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));
vi.mock("@/lib/google-workspace/google-sheets-oauth", () => ({
  decodeGoogleSheetsOAuthState: mockDecodeState,
  exchangeGoogleSheetsAuthorizationCode: mockExchangeCode,
  encryptGoogleWorkspaceToken: mockEncryptToken,
  classroomGoogleSheetsReturnUrl: (classroomId: string, status: string) =>
    `/dashboard/classrooms/${classroomId}?tab=results&googleSheets=${status}`,
}));

const userId = "64b64c88e4b0f5a2a7f21c11";
const classroomId = "64b64c88e4b0f5a2a7f21c12";

describe("Google Sheets OAuth callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockDecodeState.mockReturnValue({ userId, classroomId, nonce: "nonce-value-long-enough", exp: 9_999_999_999 });
    mockAuth.mockResolvedValue({ user: { id: userId, role: "TEACHER" } });
    mockClassroomFindFirst.mockResolvedValue({ id: classroomId });
    mockConnectionFindUnique.mockResolvedValue(null);
    mockConnectionUpsert.mockResolvedValue({ id: "connection-1" });
    mockExchangeCode.mockResolvedValue({
      accessToken: "raw-access-token",
      refreshToken: "raw-refresh-token",
      expiresAt: new Date("2026-11-29T02:00:00Z"),
      scopes: ["openid", "email", "sheets", "drive.file"],
      identity: { sub: "google-user-1", email: "Teacher@Example.com", email_verified: true },
    });
    mockEncryptToken
      .mockReturnValueOnce({ ciphertext: "encrypted-access", iv: "access-iv", tag: "access-tag" })
      .mockReturnValueOnce({ ciphertext: "encrypted-refresh", iv: "refresh-iv", tag: "refresh-tag" });
  });

  it("persists only encrypted tokens for the authenticated classroom owner", async () => {
    const route = await import("@/app/api/integrations/google-sheets/callback/route");
    const response = await route.GET(new Request("https://www.teachplayedu.com/api/integrations/google-sheets/callback?state=signed&code=oauth-code"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain(`classrooms/${classroomId}?tab=results&googleSheets=connected`);
    expect(mockConnectionUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId },
      create: expect.objectContaining({
        userId,
        email: "teacher@example.com",
        accessTokenCiphertext: "encrypted-access",
        refreshTokenCiphertext: "encrypted-refresh",
      }),
    }));
    expect(JSON.stringify(mockConnectionUpsert.mock.calls)).not.toContain("raw-access-token");
    expect(JSON.stringify(mockConnectionUpsert.mock.calls)).not.toContain("raw-refresh-token");
  });

  it("rejects a callback opened by a different signed-in account", async () => {
    mockAuth.mockResolvedValueOnce({ user: { id: "64b64c88e4b0f5a2a7f21c99", role: "TEACHER" } });
    const route = await import("@/app/api/integrations/google-sheets/callback/route");
    const response = await route.GET(new Request("https://www.teachplayedu.com/api/integrations/google-sheets/callback?state=signed&code=oauth-code"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("googleSheets=session_mismatch");
    expect(mockExchangeCode).not.toHaveBeenCalled();
    expect(mockConnectionUpsert).not.toHaveBeenCalled();
  });

  it("does not create a connection that cannot refresh after the access token expires", async () => {
    mockExchangeCode.mockResolvedValueOnce({
      accessToken: "raw-access-token",
      expiresAt: new Date("2026-11-29T02:00:00Z"),
      scopes: ["openid", "email", "sheets", "drive.file"],
      identity: { sub: "google-user-1", email: "teacher@example.com", email_verified: true },
    });
    const route = await import("@/app/api/integrations/google-sheets/callback/route");
    const response = await route.GET(new Request("https://www.teachplayedu.com/api/integrations/google-sheets/callback?state=signed&code=oauth-code"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("googleSheets=failed");
    expect(mockConnectionUpsert).not.toHaveBeenCalled();
  });
});
