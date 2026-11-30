import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectAppErrorResponse, makeRouteParams } from "@/__tests__/utils/route-test-helpers";

const mockAuth = vi.fn();
const mockIsTeacherOrAdmin = vi.fn();
const mockLoadTermSummary = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/role-guards", () => ({ isTeacherOrAdmin: mockIsTeacherOrAdmin }));
vi.mock("@/lib/services/classroom-attendance/load-classroom-attendance-month-summary", () => ({
  loadClassroomAttendanceTermSummary: mockLoadTermSummary,
}));

describe("GET classroom attendance month summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: "teacher-1", role: "TEACHER" } });
    mockIsTeacherOrAdmin.mockReturnValue(true);
    mockLoadTermSummary.mockResolvedValue({
      ok: true,
      from: "2026-11-01",
      to: "2027-04-30",
      recordedDays: 2,
      recordCount: 3,
      counts: { PRESENT: 2, ABSENT: 1, LEAVE: 0, SICK: 0, LATE: 0, LEFT_EARLY: 0 },
    });
  });

  it("rejects unauthenticated requests", async () => {
    mockAuth.mockResolvedValueOnce(null);
    const { GET } = await import("@/app/api/classrooms/[id]/attendance/summary/route");
    const response = await GET(
      new Request("https://example.test/api/classrooms/class-1/attendance/summary?from=2026-11-01&to=2027-04-30"),
      makeRouteParams({ id: "class-1" })
    );
    await expectAppErrorResponse(response, { status: 401, code: "AUTH_REQUIRED", message: "Unauthorized" });
    expect(mockLoadTermSummary).not.toHaveBeenCalled();
  });

  it("rejects non-teacher roles", async () => {
    mockIsTeacherOrAdmin.mockReturnValueOnce(false);
    const { GET } = await import("@/app/api/classrooms/[id]/attendance/summary/route");
    const response = await GET(
      new Request("https://example.test/api/classrooms/class-1/attendance/summary?from=2026-11-01&to=2027-04-30"),
      makeRouteParams({ id: "class-1" })
    );
    await expectAppErrorResponse(response, { status: 403, code: "FORBIDDEN", message: "Forbidden" });
    expect(mockLoadTermSummary).not.toHaveBeenCalled();
  });

  it("passes classroom ownership context and term range to the service", async () => {
    const { GET } = await import("@/app/api/classrooms/[id]/attendance/summary/route");
    const response = await GET(
      new Request("https://example.test/api/classrooms/class-1/attendance/summary?from=2026-11-01&to=2027-04-30"),
      makeRouteParams({ id: "class-1" })
    );
    expect(response.status).toBe(200);
    expect(mockLoadTermSummary).toHaveBeenCalledWith({
      classroomId: "class-1",
      teacherId: "teacher-1",
      from: "2026-11-01",
      to: "2027-04-30",
    });
  });
});
