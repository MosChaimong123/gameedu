import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockClassroom = vi.fn();
const mockStudent = vi.fn();
const mockUnlink = vi.fn();
const mockCancelRequest = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: mockAudit }));
vi.mock("@/lib/db", () => ({ db: {
    classroom: { findFirst: mockClassroom },
    student: { findFirst: mockStudent, updateMany: mockUnlink },
    classroomJoinRequest: { updateMany: mockCancelRequest },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
        student: { updateMany: mockUnlink },
        classroomJoinRequest: { updateMany: mockCancelRequest },
    }),
} }));

const classId = "507f1f77bcf86cd799439011";
const studentId = "507f1f77bcf86cd799439012";
const context = { params: Promise.resolve({ id: classId, studentId }) };

describe("teacher unlink student account", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAuth.mockResolvedValue({ user: { id: "teacher-a", role: "TEACHER" } });
        mockClassroom.mockResolvedValue({ id: classId });
        mockStudent.mockResolvedValue({ userId: "learner-a" });
        mockUnlink.mockResolvedValue({ count: 1 });
        mockCancelRequest.mockResolvedValue({ count: 1 });
    });

    it("rejects another room's teacher", async () => {
        mockClassroom.mockResolvedValue(null);
        const { DELETE } = await import("@/app/api/classrooms/[id]/students/[studentId]/link/route");
        expect((await DELETE(new Request("http://localhost"), context)).status).toBe(404);
        expect(mockUnlink).not.toHaveBeenCalled();
    });

    it("unlinks the expected account only and cancels its approved request", async () => {
        const { DELETE } = await import("@/app/api/classrooms/[id]/students/[studentId]/link/route");
        expect((await DELETE(new Request("http://localhost"), context)).status).toBe(200);
        expect(mockUnlink).toHaveBeenCalledWith({ where: { id: studentId, classId, userId: "learner-a" }, data: { userId: null } });
        expect(mockCancelRequest).toHaveBeenCalledWith(expect.objectContaining({ where: { classId, studentId, userId: "learner-a", status: "APPROVED" } }));
        expect(mockAudit).toHaveBeenCalled();
    });
});
