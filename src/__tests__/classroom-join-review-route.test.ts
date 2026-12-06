import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockClassroomFindFirst = vi.fn();
const mockRequestFindFirst = vi.fn();
const mockRequestUpdateMany = vi.fn();
const mockStudentFindFirst = vi.fn();
const mockStudentUpdateMany = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: mockAudit }));
vi.mock("@/lib/db", () => ({ db: {
    classroom: { findFirst: mockClassroomFindFirst },
    classroomJoinRequest: { findFirst: mockRequestFindFirst, updateMany: mockRequestUpdateMany },
    student: { findFirst: mockStudentFindFirst, updateMany: mockStudentUpdateMany },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
        classroomJoinRequest: { findFirst: mockRequestFindFirst, updateMany: mockRequestUpdateMany },
        student: { findFirst: mockStudentFindFirst, updateMany: mockStudentUpdateMany },
    }),
} }));

const classId = "507f1f77bcf86cd799439011";
const requestId = "507f1f77bcf86cd799439013";
const studentId = "507f1f77bcf86cd799439012";
const context = { params: Promise.resolve({ id: classId }) };
const request = () => new Request("http://localhost/api/classrooms/join-requests", { method: "POST", body: JSON.stringify({ requestId, decision: "approve" }) });

describe("teacher classroom join review", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAuth.mockResolvedValue({ user: { id: "teacher-a", role: "TEACHER" } });
        mockClassroomFindFirst.mockResolvedValue({ id: classId });
        mockRequestFindFirst.mockResolvedValue({ id: requestId, studentId, userId: "learner-a" });
        mockStudentFindFirst.mockResolvedValue(null);
        mockStudentUpdateMany.mockResolvedValue({ count: 1 });
        mockRequestUpdateMany.mockResolvedValue({ count: 1 });
    });

    it("blocks a teacher who does not own the room", async () => {
        mockClassroomFindFirst.mockResolvedValue(null);
        const { POST } = await import("@/app/api/classrooms/[id]/join-requests/route");
        expect((await POST(request(), context)).status).toBe(404);
        expect(mockStudentUpdateMany).not.toHaveBeenCalled();
    });

    it("blocks a student from reviewing requests", async () => {
        mockAuth.mockResolvedValue({ user: { id: "learner-a", role: "STUDENT" } });
        const { POST } = await import("@/app/api/classrooms/[id]/join-requests/route");
        expect((await POST(request(), context)).status).toBe(403);
        expect(mockRequestFindFirst).not.toHaveBeenCalled();
    });

    it("links only a currently unlinked roster record", async () => {
        const { POST } = await import("@/app/api/classrooms/[id]/join-requests/route");
        expect((await POST(request(), context)).status).toBe(200);
        expect(mockStudentUpdateMany).toHaveBeenCalledWith({ where: { id: studentId, classId, OR: [{ userId: null }, { userId: { isSet: false } }] }, data: { userId: "learner-a" } });
        expect(mockRequestUpdateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "APPROVED" }) }));
    });

    it("rejects a stale request when the name was already claimed", async () => {
        mockStudentUpdateMany.mockResolvedValue({ count: 0 });
        const { POST } = await import("@/app/api/classrooms/[id]/join-requests/route");
        expect((await POST(request(), context)).status).toBe(409);
        expect(mockRequestUpdateMany).not.toHaveBeenCalled();
    });
});
