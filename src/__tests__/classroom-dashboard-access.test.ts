import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClassroomDashboardForTeacher } from "@/lib/services/classroom-dashboard/get-classroom-dashboard";

const { mockClassroomFindUnique, mockLineStudentAccountLinkFindMany, mockLineStudentBindingFindMany } = vi.hoisted(() => ({
  mockClassroomFindUnique: vi.fn(),
  mockLineStudentAccountLinkFindMany: vi.fn(),
  mockLineStudentBindingFindMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    classroom: {
      findUnique: mockClassroomFindUnique,
    },
    lineStudentAccountLink: {
      findMany: mockLineStudentAccountLinkFindMany,
    },
    lineStudentBinding: { findMany: mockLineStudentBindingFindMany },
  },
}));

describe("classroom dashboard access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLineStudentAccountLinkFindMany.mockResolvedValue([]);
    mockLineStudentBindingFindMany.mockResolvedValue([]);
  });

  it("returns not_found when the classroom does not exist", async () => {
    mockClassroomFindUnique.mockResolvedValueOnce(null);

    const result = await getClassroomDashboardForTeacher("class-missing", "teacher-1");

    expect(result).toEqual({ status: "not_found" });
    expect(mockClassroomFindUnique).toHaveBeenCalledTimes(1);
    expect(mockClassroomFindUnique).toHaveBeenCalledWith({
      where: { id: "class-missing" },
      select: { teacherId: true },
    });
  });

  it("returns forbidden without loading the full dashboard payload for another teacher", async () => {
    mockClassroomFindUnique.mockResolvedValueOnce({ teacherId: "teacher-2" });

    const result = await getClassroomDashboardForTeacher("class-1", "teacher-1");

    expect(result).toEqual({ status: "forbidden" });
    expect(mockClassroomFindUnique).toHaveBeenCalledTimes(1);
  });

  it("loads the dashboard payload only after ownership is confirmed", async () => {
    mockClassroomFindUnique
      .mockResolvedValueOnce({ teacherId: "teacher-1" })
      .mockResolvedValueOnce({
        id: "class-1",
        teacherId: "teacher-1",
        name: "Class 1",
        emoji: null,
        image: null,
        theme: null,
        grade: null,
        gamifiedSettings: null,
        levelConfig: null,
        quizReviewMode: null,
        createdAt: new Date("2026-04-02T00:00:00.000Z"),
        updatedAt: new Date("2026-04-02T00:00:00.000Z"),
        students: [
          {
            id: "student-1",
            name: "Student One",
            nickname: null,
            avatar: null,
            attendance: 0,
            behaviorPoints: 0,
            gold: 100,
            lastGoldAt: null,
            lastCheckIn: null,
            streak: 0,
            inventory: [{ itemId: "item_buckler", quantity: 1 }],
            battleLoadout: ["item_buckler"],
            equippedFrame: null,
            negamonSkills: [],
            order: 1,
            classId: "class-1",
            userId: null,
            loginCode: "111111",
            createdAt: new Date("2026-04-02T00:00:00.000Z"),
            updatedAt: new Date("2026-04-02T00:00:00.000Z"),
            submissions: [],
          },
        ],
        skills: [],
        assignments: [],
        lineBotGroups: [],
      });
    mockLineStudentAccountLinkFindMany.mockResolvedValueOnce([
      {
        studentId: "student-1",
        lineUserId: "Uline-user-1234",
        createdAt: new Date("2026-06-03T04:00:00.000Z"),
      },
    ]);

    const result = await getClassroomDashboardForTeacher("class-1", "teacher-1");

    expect(result).toMatchObject({
      status: "ok",
      classroom: {
        id: "class-1",
        teacherId: "teacher-1",
        students: [
          expect.objectContaining({
            id: "student-1",
            battleLoadout: ["item_buckler"],
            lineLink: {
              linked: true,
              linkedAt: new Date("2026-06-03T04:00:00.000Z"),
              lineUserId: "Uline-user-1234",
              displayName: null,
            },
          }),
        ],
      },
    });
    expect(mockClassroomFindUnique).toHaveBeenNthCalledWith(1, {
      where: { id: "class-1" },
      select: { teacherId: true },
    });
    expect(mockClassroomFindUnique).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { id: "class-1" },
    }));
  });
});
