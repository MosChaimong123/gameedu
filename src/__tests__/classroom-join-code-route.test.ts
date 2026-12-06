import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockClassroom = vi.fn();
const mockFindCode = vi.fn();
const mockCreateCode = vi.fn();
const mockUpdateCode = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/db", () => ({ db: {
    classroom: { findFirst: mockClassroom },
    classroomJoinCode: { findUnique: mockFindCode, create: mockCreateCode, update: mockUpdateCode },
} }));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: mockAudit }));
vi.mock("@/lib/classroom-join-code", () => ({ createClassroomJoinCode: () => "ABCDEFGH" }));

const classId = "507f1f77bcf86cd799439011";
const context = { params: Promise.resolve({ id: classId }) };
const request = (action: string) => new Request("http://localhost", { method: "POST", body: JSON.stringify({ action }) });

describe("teacher room code management", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAuth.mockResolvedValue({ user: { id: "teacher-a", role: "TEACHER" } });
        mockClassroom.mockResolvedValue({ id: classId });
        mockFindCode.mockResolvedValue({ code: "OLD23456", disabledAt: null });
        mockUpdateCode.mockResolvedValue({ code: "ABCDEFGH", disabledAt: null });
    });

    it("does not reveal a code to a different teacher", async () => {
        mockClassroom.mockResolvedValue(null);
        const { GET } = await import("@/app/api/classrooms/[id]/join-code/route");
        expect((await GET(new Request("http://localhost"), context)).status).toBe(404);
        expect(mockFindCode).not.toHaveBeenCalled();
    });

    it("rotates the active code", async () => {
        const { POST } = await import("@/app/api/classrooms/[id]/join-code/route");
        const response = await POST(request("rotate"), context);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ code: "ABCDEFGH", disabled: false });
        expect(mockUpdateCode).toHaveBeenCalledWith(expect.objectContaining({ where: { classId }, data: expect.objectContaining({ code: "ABCDEFGH", disabledAt: null }) }));
    });

    it("disables a code without deleting the room", async () => {
        mockUpdateCode.mockResolvedValue({ code: "OLD23456", disabledAt: new Date() });
        const { POST } = await import("@/app/api/classrooms/[id]/join-code/route");
        const response = await POST(request("disable"), context);
        expect(await response.json()).toEqual({ code: "OLD23456", disabled: true });
        expect(mockUpdateCode).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ disabledAt: expect.any(Date) }) }));
    });

    it("returns the winner of a concurrent first code creation", async () => {
        mockFindCode.mockResolvedValueOnce(null).mockResolvedValueOnce({ code: "WINNER23", disabledAt: null });
        mockCreateCode.mockRejectedValue({ code: "P2002" });
        const { POST } = await import("@/app/api/classrooms/[id]/join-code/route");
        const response = await POST(request("create"), context);
        expect(await response.json()).toEqual({ code: "WINNER23", disabled: false });
    });
});
