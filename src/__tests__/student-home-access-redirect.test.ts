import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockAuth = vi.fn();
const mockFindStudent = vi.fn();
const mockCreateAccessSession = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({ db: { student: { findFirst: mockFindStudent } } }));
vi.mock("@/lib/auth/student-access-session", () => ({
  createStudentAccessSession: mockCreateAccessSession,
  getStudentAccessCookieOptions: () => ({ httpOnly: true, path: "/" }),
  STUDENT_ACCESS_COOKIE: "student_access",
}));
vi.mock("@/lib/security/rate-limit", () => ({
  digestRateLimitIdentifier: () => "digest",
  getRequestClientIdentifier: () => "client",
}));

describe("student home access redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockFindStudent.mockResolvedValue({ id: "student-1", classId: "class-1", loginCodeVersion: 1, loginCodeDisabledAt: null });
    mockCreateAccessSession.mockResolvedValue({ token: "session-token", expiresAt: new Date("2030-01-01") });
  });

  it("keeps the browser on its public host when the server request uses 0.0.0.0", async () => {
    const { GET } = await import("@/app/student/home/access/[studentId]/route");
    const response = await GET(
      new NextRequest("http://0.0.0.0:10000/student/home/access/student-1?next=%2Fstudent%2Faccess"),
      { params: Promise.resolve({ studentId: "student-1" }) },
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe("/student/access");
    expect(response.cookies.get("student_access")?.value).toBe("session-token");
  });
});
