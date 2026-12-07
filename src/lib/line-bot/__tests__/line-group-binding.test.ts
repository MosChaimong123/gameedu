import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClassroomFindUnique = vi.fn();
const mockLineGroupFindFirst = vi.fn();
const mockLineGroupFindUnique = vi.fn();
const mockLineGroupCreate = vi.fn();
const mockLineGroupUpdateMany = vi.fn();
const mockStudentBindingDeleteMany = vi.fn();
const mockTransaction = vi.fn();

vi.mock("@/lib/db", () => {
    const tx = {
        lineBotGroup: {
            findUnique: mockLineGroupFindUnique,
            updateMany: mockLineGroupUpdateMany,
        },
        lineStudentBinding: { deleteMany: mockStudentBindingDeleteMany },
    };
    return {
        db: {
            classroom: { findUnique: mockClassroomFindUnique },
            lineBotGroup: {
                findFirst: mockLineGroupFindFirst,
                findUnique: mockLineGroupFindUnique,
                create: mockLineGroupCreate,
                updateMany: mockLineGroupUpdateMany,
            },
            $transaction: mockTransaction.mockImplementation((callback) => callback(tx)),
        },
        getOptionalDbModel: (name: string) => name === "lineStudentBinding" ? { deleteMany: mockStudentBindingDeleteMany } : undefined,
    };
});

describe("LINE group classroom binding", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockClassroomFindUnique.mockResolvedValue({ id: "class-b", name: "Room B" });
        mockLineGroupFindFirst.mockResolvedValue(null);
        mockLineGroupFindUnique.mockResolvedValue(null);
        mockLineGroupCreate.mockResolvedValue({ id: "group-record-1" });
        mockLineGroupUpdateMany.mockResolvedValue({ count: 1 });
        mockStudentBindingDeleteMany.mockResolvedValue({ count: 1 });
    });

    it("does not silently move a group already assigned to another classroom", async () => {
        mockLineGroupFindUnique.mockResolvedValue({
            id: "group-record-1",
            classroomId: "class-a",
            classroom: { name: "Room A" },
        });

        const { bindLineGroupToClassroom } = await import("@/lib/line-bot/repository");
        await expect(bindLineGroupToClassroom({ lineGroupId: "line-group-1", classroomId: "class-b" })).resolves.toEqual({
            ok: false,
            reason: "ALREADY_BOUND",
            classroomName: "Room A",
        });
        expect(mockLineGroupUpdateMany).not.toHaveBeenCalled();
        expect(mockLineGroupCreate).not.toHaveBeenCalled();
    });

    it("keeps a repeated bind to the same classroom idempotent", async () => {
        mockLineGroupFindUnique.mockResolvedValue({
            id: "group-record-1",
            classroomId: "class-b",
            classroom: { name: "Room B" },
        });

        const { bindLineGroupToClassroom } = await import("@/lib/line-bot/repository");
        await expect(bindLineGroupToClassroom({ lineGroupId: "line-group-1", classroomId: "class-b" })).resolves.toEqual({
            ok: true,
            classroomName: "Room B",
        });
        expect(mockLineGroupUpdateMany).toHaveBeenCalledWith({
            where: { id: "group-record-1" },
            data: { isActive: true },
        });
    });

    it("rejects a second LINE group for the same classroom", async () => {
        mockLineGroupFindFirst.mockResolvedValue({ lineGroupId: "existing-line-group" });
        mockLineGroupFindUnique.mockResolvedValue({ id: "group-record-2", classroomId: null, classroom: null });

        const { bindLineGroupToClassroom } = await import("@/lib/line-bot/repository");
        await expect(bindLineGroupToClassroom({ lineGroupId: "new-line-group", classroomId: "class-b" })).resolves.toEqual({
            ok: false,
            reason: "CLASSROOM_ALREADY_HAS_GROUP",
            classroomName: "Room B",
        });
        expect(mockLineGroupCreate).not.toHaveBeenCalled();
        expect(mockLineGroupUpdateMany).not.toHaveBeenCalled();
    });

    it("claims an unbound group without overwriting another concurrent binding", async () => {
        mockLineGroupFindUnique.mockResolvedValue({
            id: "group-record-1",
            classroomId: null,
            classroom: null,
        });

        const { bindLineGroupToClassroom } = await import("@/lib/line-bot/repository");
        await expect(bindLineGroupToClassroom({ lineGroupId: "line-group-1", classroomId: "class-b" })).resolves.toEqual({
            ok: true,
            classroomName: "Room B",
        });
        expect(mockLineGroupUpdateMany).toHaveBeenCalledWith({
            where: {
                id: "group-record-1",
                OR: [{ classroomId: null }, { classroomId: { isSet: false } }],
            },
            data: { classroomId: "class-b", isActive: true },
        });
    });

    it("clears the room and group-only student bindings when the bot leaves", async () => {
        mockLineGroupFindUnique.mockResolvedValue({ classroomId: "class-a" });

        const { deactivateLineBotGroup } = await import("@/lib/line-bot/repository");
        await expect(deactivateLineBotGroup("line-group-1")).resolves.toEqual({ classroomId: "class-a" });
        expect(mockTransaction).toHaveBeenCalledOnce();
        expect(mockStudentBindingDeleteMany).toHaveBeenCalledWith({ where: { lineGroupId: "line-group-1" } });
        expect(mockLineGroupUpdateMany).toHaveBeenCalledWith({
            where: { lineGroupId: "line-group-1" },
            data: { isActive: false, classroomId: null },
        });
    });
});
