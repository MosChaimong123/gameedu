import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockClassroomFindUnique = vi.fn();
const mockRedirect = vi.fn(() => {
  throw new Error("NEXT_REDIRECT");
});
const mockNotFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

vi.mock("@/lib/services/classroom-dashboard/get-classroom-dashboard", () => ({
  getClassroomDashboardForTeacher: mockClassroomFindUnique,
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
  notFound: mockNotFound,
}));

vi.mock("@/components/classroom/classroom-dashboard", () => ({
  ClassroomDashboard: () => null,
}));

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children: unknown }) => children,
  TabsContent: ({ children }: { children: unknown }) => children,
  TabsList: ({ children }: { children: unknown }) => children,
}));

vi.mock("@/components/classroom/AnalyticsDashboard", () => ({
  AnalyticsDashboard: () => null,
}));

vi.mock("@/components/classroom/attendance-history-tab", () => ({
  AttendanceHistoryTab: () => null,
}));

vi.mock("@/components/classroom/translated-tabs-triggers", () => ({
  TranslatedTabsTriggers: () => null,
}));

vi.mock("@/components/board/ClassBoard", () => ({
  ClassBoard: () => null,
}));

vi.mock("@/app/dashboard/classrooms/[id]/classroom-page-back-link", () => ({
  ClassroomPageBackLink: () => null,
}));

describe("dashboard classroom page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: "teacher-1" } });
    mockClassroomFindUnique.mockResolvedValue({
      status: "ok",
      classroom: {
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
        students: [],
        skills: [],
        assignments: [],
      },
    });
  });

  it("queries only the classroom fields needed by the dashboard view", async () => {
    const ClassroomPage = (await import("@/app/dashboard/classrooms/[id]/page")).default;

    await ClassroomPage({
      params: Promise.resolve({ id: "class-1" }),
      searchParams: Promise.resolve({}),
    });

    expect(mockClassroomFindUnique).toHaveBeenCalledWith("class-1", "teacher-1");
  });

  it("normalizes valid deep-link query for assignments focus", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );
    const result = normalizeClassroomPageQuery({
      tab: "classroom",
      focus: "assignments",
      highlightAssignmentId: "507f1f77bcf86cd799439011",
    });
    expect(result).toEqual({
      defaultTab: "work",
      workSection: "assignments",
      attendanceSection: "take",
      classFocus: "assignments",
      highlightAssignmentId: "507f1f77bcf86cd799439011",
      studentLookup: null,
      manageStudentId: null,
      historyStudentId: null,
      rewardGamePin: null,
    });
  });

  it("keeps a bounded student lookup deep-link query", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );
    const result = normalizeClassroomPageQuery({
      tab: "classroom",
      studentLookup: "Alice Example",
    });
    expect(result).toEqual({
      defaultTab: "students",
      workSection: "assignments",
      attendanceSection: "take",
      classFocus: null,
      highlightAssignmentId: null,
      studentLookup: "Alice Example",
      manageStudentId: null,
      historyStudentId: null,
      rewardGamePin: null,
    });
  });

  it("keeps exact manage/history student deep links when object ids are valid", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );
    const result = normalizeClassroomPageQuery({
      tab: "classroom",
      manageStudentId: "507f1f77bcf86cd799439011",
      historyStudentId: "507f1f77bcf86cd799439012",
    });
    expect(result).toEqual({
      defaultTab: "students",
      workSection: "assignments",
      attendanceSection: "take",
      classFocus: null,
      highlightAssignmentId: null,
      studentLookup: null,
      manageStudentId: "507f1f77bcf86cd799439011",
      historyStudentId: "507f1f77bcf86cd799439012",
      rewardGamePin: null,
    });
  });

  it("retires the economy tab while keeping the bounded audit query", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );
    const result = normalizeClassroomPageQuery({
      tab: "economy",
      rewardGamePin: "  GAME-PIN-1234567890-ABCDEFGHIJKL-extra  ",
    });
    expect(result).toEqual({
      defaultTab: "students",
      workSection: "assignments",
      attendanceSection: "take",
      classFocus: null,
      highlightAssignmentId: null,
      studentLookup: null,
      manageStudentId: null,
      historyStudentId: null,
      rewardGamePin: "GAME-PIN-1234567890-ABCDEFGHIJKL",
    });
  });

  it("sanitizes unsupported tab/focus/highlight query", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );
    const result = normalizeClassroomPageQuery({
      tab: "something-else",
      focus: "other",
      highlightAssignmentId: "bad-id",
    });
    expect(result).toEqual({
      defaultTab: "overview",
      workSection: "assignments",
      attendanceSection: "take",
      classFocus: null,
      highlightAssignmentId: null,
      studentLookup: null,
      manageStudentId: null,
      historyStudentId: null,
      rewardGamePin: null,
    });
  });

  it("maps legacy navigation tabs to the new classroom workspaces", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );

    expect(normalizeClassroomPageQuery({ tab: "lessons" })).toMatchObject({
      defaultTab: "work",
      workSection: "lessons",
    });
    expect(normalizeClassroomPageQuery({ tab: "courses" })).toMatchObject({
      defaultTab: "work",
      workSection: "courses",
    });
    expect(normalizeClassroomPageQuery({ tab: "analytics" })).toMatchObject({
      defaultTab: "results",
    });
    expect(normalizeClassroomPageQuery({ tab: "classroom" })).toMatchObject({
      defaultTab: "students",
    });
  });

  it("lets a specific assignment deep link override a generic navigation tab", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );

    expect(normalizeClassroomPageQuery({
      tab: "board",
      highlightAssignmentId: "507f1f77bcf86cd799439011",
    })).toMatchObject({
      defaultTab: "work",
      workSection: "assignments",
      highlightAssignmentId: "507f1f77bcf86cd799439011",
    });
  });

  it("normalizes attendance sub-workspaces", async () => {
    const { normalizeClassroomPageQuery } = await import(
      "@/app/dashboard/classrooms/[id]/classroom-page-query"
    );

    expect(normalizeClassroomPageQuery({ tab: "attendance", attendance: "history" })).toMatchObject({
      defaultTab: "attendance",
      attendanceSection: "history",
    });
    expect(normalizeClassroomPageQuery({ tab: "attendance", attendance: "behavior" })).toMatchObject({
      defaultTab: "attendance",
      attendanceSection: "behavior",
    });
    expect(normalizeClassroomPageQuery({ tab: "attendance", attendance: "unsupported" })).toMatchObject({
      defaultTab: "attendance",
      attendanceSection: "take",
    });
  });

  it("redirects away when the classroom is owned by another teacher", async () => {
    mockClassroomFindUnique.mockResolvedValue({ status: "forbidden" });
    const ClassroomPage = (await import("@/app/dashboard/classrooms/[id]/page")).default;

    await expect(
      ClassroomPage({
        params: Promise.resolve({ id: "class-1" }),
        searchParams: Promise.resolve({}),
      })
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/dashboard/classrooms");
  });

  it("renders not found when the classroom no longer exists", async () => {
    mockClassroomFindUnique.mockResolvedValueOnce({ status: "not_found" });
    const ClassroomPage = (await import("@/app/dashboard/classrooms/[id]/page")).default;

    await expect(
      ClassroomPage({
        params: Promise.resolve({ id: "class-missing" }),
        searchParams: Promise.resolve({}),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });
});
