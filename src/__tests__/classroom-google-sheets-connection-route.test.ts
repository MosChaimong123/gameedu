import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockClassroomFindFirst = vi.fn();
const mockConnectionFindUnique = vi.fn();
const mockConnectionDelete = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({
  db: {
    classroom: { findFirst: mockClassroomFindFirst },
    googleWorkspaceConnection: {
      findUnique: mockConnectionFindUnique,
      delete: mockConnectionDelete,
    },
  },
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

const userId = "64b64c88e4b0f5a2a7f21c11";
const classroomId = "64b64c88e4b0f5a2a7f21c12";

describe("classroom Google Sheets connection route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    process.env.GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret";
    process.env.AUTH_SECRET = "auth-secret-with-enough-entropy-for-tests";
    process.env.NEXT_PUBLIC_APP_URL = "https://www.teachplayedu.com";
    mockAuth.mockResolvedValue({ user: { id: userId, role: "TEACHER" } });
    mockClassroomFindFirst.mockResolvedValue({ id: classroomId });
    mockConnectionFindUnique.mockResolvedValue(null);
  });

  it("fails closed before authentication when the classroom is outside the rollout", async () => {
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "another-classroom";
    const route = await import("@/app/api/classrooms/[id]/google-sheets/connection/route");
    const response = await route.GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: classroomId }),
    });
    expect(response.status).toBe(404);
    expect(mockAuth).not.toHaveBeenCalled();
    expect(mockConnectionFindUnique).not.toHaveBeenCalled();
  });

  it("requires an authenticated classroom owner", async () => {
    mockAuth.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/connection/route");
    const response = await route.GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: classroomId }),
    });
    expect(response.status).toBe(401);
    expect(mockConnectionFindUnique).not.toHaveBeenCalled();
  });

  it("does not expose encrypted tokens in connection status", async () => {
    mockConnectionFindUnique.mockResolvedValueOnce({
      email: "teacher@example.com",
      scopes: ["openid", "email"],
      status: "ACTIVE",
      lastValidatedAt: new Date("2026-11-29T00:00:00Z"),
      updatedAt: new Date("2026-11-29T00:00:00Z"),
      accessTokenCiphertext: "must-not-leak",
    });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/connection/route");
    const response = await route.GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: classroomId }),
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.connected).toBe(true);
    expect(JSON.stringify(body)).not.toContain("must-not-leak");
  });

  it("returns a Google authorization URL only for the owning teacher", async () => {
    const route = await import("@/app/api/classrooms/[id]/google-sheets/connection/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: classroomId }),
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.authorizationUrl).toMatch(/^https:\/\/accounts\.google\.com\//);
    expect(mockClassroomFindFirst).toHaveBeenCalledWith({
      where: { id: classroomId, teacherId: userId },
      select: { id: true },
    });
  });

  it("treats disconnecting an absent connection as an idempotent success", async () => {
    const route = await import("@/app/api/classrooms/[id]/google-sheets/connection/route");
    const response = await route.DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: classroomId }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, disconnected: false });
    expect(mockConnectionDelete).not.toHaveBeenCalled();
  });
});
