import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockIsTeacherOrAdmin = vi.fn();
const mockGetTeacherAcademicReport = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/role-guards", () => ({ isTeacherOrAdmin: mockIsTeacherOrAdmin }));
vi.mock("@/lib/services/teacher/get-teacher-academic-report", () => ({
    getTeacherAcademicReport: mockGetTeacherAcademicReport,
}));

describe("GET /api/teacher/academic-report", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockIsTeacherOrAdmin.mockReturnValue(true);
        mockGetTeacherAcademicReport.mockResolvedValue({ summary: { studentCount: 0 } });
    });

    it("rejects unauthenticated requests", async () => {
        mockRequireSessionUser.mockResolvedValue(null);
        const { GET } = await import("@/app/api/teacher/academic-report/route");

        const response = await GET(new Request("http://localhost/api/teacher/academic-report"));

        expect(response.status).toBe(401);
        expect(mockGetTeacherAcademicReport).not.toHaveBeenCalled();
    });

    it("rejects users outside teacher and admin roles", async () => {
        mockRequireSessionUser.mockResolvedValue({ id: "student-1", role: "STUDENT" });
        mockIsTeacherOrAdmin.mockReturnValue(false);
        const { GET } = await import("@/app/api/teacher/academic-report/route");

        const response = await GET(new Request("http://localhost/api/teacher/academic-report"));

        expect(response.status).toBe(403);
        expect(mockGetTeacherAcademicReport).not.toHaveBeenCalled();
    });

    it("passes the authenticated owner and filters to the report service", async () => {
        mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
        const { GET } = await import("@/app/api/teacher/academic-report/route");

        const response = await GET(new Request("http://localhost/api/teacher/academic-report?subjectId=science_technology&grade=m1&academicYear=2570&termId=term-2&classroomId=class-1"));

        expect(response.status).toBe(200);
        expect(mockGetTeacherAcademicReport).toHaveBeenCalledWith("teacher-1", {
            subjectId: "science_technology",
            grade: "m1",
            academicYear: "2570",
            termId: "term-2",
            classroomId: "class-1",
        });
    });
});
