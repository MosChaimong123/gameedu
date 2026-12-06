import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockAccount = vi.fn();
const mockCode = vi.fn();
const mockStudentFindMany = vi.fn();
const mockStudentFindFirst = vi.fn();
const mockRequestFind = vi.fn();
const mockRequestCreate = vi.fn();
const mockRequestUpdateMany = vi.fn();
const mockLimit = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({ db: {
    account: { findFirst: mockAccount },
    classroomJoinCode: { findUnique: mockCode },
    student: { findMany: mockStudentFindMany, findFirst: mockStudentFindFirst },
    classroomJoinRequest: { findUnique: mockRequestFind, create: mockRequestCreate, updateMany: mockRequestUpdateMany },
} }));
vi.mock("@/lib/security/rate-limit", () => ({
    consumeRateLimitWithStore: mockLimit,
    digestRateLimitIdentifier: (value: string) => `digest:${value}`,
}));

describe("shared classroom join code", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAuth.mockResolvedValue({ user: { id: "user-a", role: "STUDENT" } });
        mockAccount.mockResolvedValue({ id: "google-a" });
        mockLimit.mockResolvedValue({ allowed: true });
        mockCode.mockResolvedValue({ classId: "507f1f77bcf86cd799439011", disabledAt: null, classroom: { name: "Room" } });
        mockStudentFindMany.mockResolvedValue([]);
        mockStudentFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "507f1f77bcf86cd799439012" });
        mockRequestFind.mockResolvedValue(null);
        mockRequestCreate.mockResolvedValue({});
        mockRequestUpdateMany.mockResolvedValue({ count: 1 });
    });

    it("requires a linked Google account before showing the roster", async () => {
        mockAccount.mockResolvedValue(null);
        const { lookupClassroomJoinCode } = await import("@/app/student/classroom-join-actions");
        expect(await lookupClassroomJoinCode("ABCDEFGH")).toHaveProperty("error");
        expect(mockCode).not.toHaveBeenCalled();
    });

    it("rejects a disabled room code", async () => {
        mockCode.mockResolvedValue({ classId: "507f1f77bcf86cd799439011", disabledAt: new Date(), classroom: { name: "Room" } });
        const { lookupClassroomJoinCode } = await import("@/app/student/classroom-join-actions");
        expect(await lookupClassroomJoinCode("ABCDEFGH")).toHaveProperty("error");
        expect(mockStudentFindMany).not.toHaveBeenCalled();
    });

    it("returns roster entries whose optional userId field is not set in MongoDB", async () => {
        mockStudentFindMany.mockResolvedValue([{ id: "student-a", name: "Learner", order: 0 }]);
        const { lookupClassroomJoinCode } = await import("@/app/student/classroom-join-actions");
        expect(await lookupClassroomJoinCode("ABCDEFGH")).toEqual({ className: "Room", students: [{ id: "student-a", name: "Learner", order: 0 }] });
        expect(mockStudentFindMany).toHaveBeenCalledWith({
            where: { classId: "507f1f77bcf86cd799439011", OR: [{ userId: null }, { userId: { isSet: false } }] },
            select: { id: true, name: true, order: true },
            orderBy: [{ order: "asc" }, { name: "asc" }],
        });
    });

    it("rejects malformed and unknown room codes", async () => {
        const { lookupClassroomJoinCode } = await import("@/app/student/classroom-join-actions");
        expect(await lookupClassroomJoinCode("bad")).toHaveProperty("error");
        expect(mockCode).not.toHaveBeenCalled();
        mockCode.mockResolvedValue(null);
        expect(await lookupClassroomJoinCode("ABCDEFGH")).toHaveProperty("error");
        expect(mockStudentFindMany).not.toHaveBeenCalled();
    });

    it("rate limits repeated code guesses", async () => {
        mockLimit.mockResolvedValue({ allowed: false });
        const { lookupClassroomJoinCode } = await import("@/app/student/classroom-join-actions");
        expect(await lookupClassroomJoinCode("ABCDEFGH")).toHaveProperty("error");
        expect(mockCode).not.toHaveBeenCalled();
    });

    it("prevents another request while one is pending", async () => {
        mockRequestFind.mockResolvedValue({ status: "PENDING" });
        const { requestClassroomJoin } = await import("@/app/student/classroom-join-actions");
        expect(await requestClassroomJoin("ABCDEFGH", "507f1f77bcf86cd799439012")).toHaveProperty("error");
        expect(mockRequestCreate).not.toHaveBeenCalled();
    });

    it("does not let a linked account claim another roster name", async () => {
        mockStudentFindFirst.mockReset().mockResolvedValue({ id: "already-linked" });
        const { requestClassroomJoin } = await import("@/app/student/classroom-join-actions");
        expect(await requestClassroomJoin("ABCDEFGH", "507f1f77bcf86cd799439012")).toHaveProperty("error");
        expect(mockRequestCreate).not.toHaveBeenCalled();
    });

    it("does not accept a roster name from another classroom", async () => {
        mockStudentFindFirst.mockReset().mockResolvedValueOnce(null).mockResolvedValueOnce(null);
        const { requestClassroomJoin } = await import("@/app/student/classroom-join-actions");
        expect(await requestClassroomJoin("ABCDEFGH", "507f1f77bcf86cd799439099")).toHaveProperty("error");
        expect(mockStudentFindFirst).toHaveBeenLastCalledWith({
            where: { id: "507f1f77bcf86cd799439099", classId: "507f1f77bcf86cd799439011", OR: [{ userId: null }, { userId: { isSet: false } }] },
            select: { id: true },
        });
        expect(mockRequestCreate).not.toHaveBeenCalled();
    });

    it("creates a pending request without linking a student", async () => {
        const { requestClassroomJoin } = await import("@/app/student/classroom-join-actions");
        expect(await requestClassroomJoin("ABCDEFGH", "507f1f77bcf86cd799439012")).toEqual({ success: true, className: "Room" });
        expect(mockRequestCreate).toHaveBeenCalledWith(expect.objectContaining({
            data: { classId: "507f1f77bcf86cd799439011", userId: "user-a", studentId: "507f1f77bcf86cd799439012", status: "PENDING" },
        }));
    });

    it("rejects a concurrent duplicate instead of replacing the pending choice", async () => {
        mockRequestCreate.mockRejectedValue({ code: "P2002" });
        const { requestClassroomJoin } = await import("@/app/student/classroom-join-actions");
        expect(await requestClassroomJoin("ABCDEFGH", "507f1f77bcf86cd799439012")).toHaveProperty("error");
        expect(mockRequestUpdateMany).not.toHaveBeenCalled();
    });

    it("retries a rejected request only while its status is still rejected", async () => {
        mockRequestFind.mockResolvedValue({ id: "507f1f77bcf86cd799439013", status: "REJECTED" });
        const { requestClassroomJoin } = await import("@/app/student/classroom-join-actions");
        expect(await requestClassroomJoin("ABCDEFGH", "507f1f77bcf86cd799439012")).toEqual({ success: true, className: "Room" });
        expect(mockRequestUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: "507f1f77bcf86cd799439013", classId: "507f1f77bcf86cd799439011", userId: "user-a", status: { in: ["REJECTED", "CANCELLED"] } },
        }));
    });
});

describe("room code format", () => {
    it("normalizes printed codes without pulling crypto into browser code", async () => {
        const { normalizeClassroomJoinCode, isClassroomJoinCode } = await import("@/lib/classroom-join-code-format");
        expect(normalizeClassroomJoinCode("ab cd-efgh")).toBe("ABCDEFGH");
        expect(isClassroomJoinCode("ab cd-efgh")).toBe(true);
        expect(isClassroomJoinCode("ABCDIJKL")).toBe(false);
    });
});
