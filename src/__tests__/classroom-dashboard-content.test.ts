import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ClassroomDashboardContent } from "@/components/classroom/classroom-dashboard-content";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

const mockClassroomTableSpy = vi.fn();

vi.mock("@/components/classroom/classroom-table", () => ({
  ClassroomTable: (props: unknown) => {
    mockClassroomTableSpy(props);
    return React.createElement("div");
  },
}));

const baseClassroom: ClassroomDashboardViewModel = {
  id: "class-1",
  teacherId: "teacher-1",
  name: "Class 1",
  emoji: "🏫",
  image: null,
  theme: "from-sky-500 to-indigo-500",
  grade: "P6",
  gamifiedSettings: {},
  levelConfig: null,
  quizReviewMode: "after_each",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  students: [
    {
      id: "student-1",
      name: "Alice",
      nickname: null,
      avatar: null,
      attendance: "PRESENT",
      behaviorPoints: 12,
      gold: 30,
      lastGoldAt: null,
      lastCheckIn: null,
      streak: 1,
      inventory: [],
      battleLoadout: [],
      equippedFrame: null,
      negamonSkills: [],
      order: 0,
      classId: "class-1",
      userId: null,
      loginCode: "111111",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      submissions: [],
    },
  ],
  skills: [],
  assignments: [],
};

describe("classroom dashboard content", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("routes an empty classroom through the single table view", () => {
    renderToStaticMarkup(
      React.createElement(ClassroomDashboardContent, {
        classroom: { ...baseClassroom, students: [] },
        isAttendanceMode: false,
        isSelectMultiple: false,
        groupFilter: "all",
        visibleStudentIds: [],
        selectedStudentIds: [],
        onStudentClick: vi.fn(),
        onHistoryStudent: vi.fn(),
      })
    );

    expect(mockClassroomTableSpy).toHaveBeenCalledTimes(1);
    expect((mockClassroomTableSpy.mock.calls[0][0] as { students: unknown[] }).students).toEqual([]);
  });

  it("routes a populated classroom through the single table view", () => {
    renderToStaticMarkup(
      React.createElement(ClassroomDashboardContent, {
        classroom: baseClassroom,
        isAttendanceMode: false,
        isSelectMultiple: false,
        groupFilter: "all",
        visibleStudentIds: [],
        selectedStudentIds: [],
        onStudentClick: vi.fn(),
        onHistoryStudent: vi.fn(),
      })
    );

    expect(mockClassroomTableSpy).toHaveBeenCalledTimes(1);
    const props = mockClassroomTableSpy.mock.calls[0][0] as {
      classId: string;
      students: Array<{ id: string }>;
      onHistoryStudent: (studentId: string) => void;
    };
    expect(props.classId).toBe("class-1");
    expect(props.students.map((student) => student.id)).toEqual(["student-1"]);
    expect(props.onHistoryStudent).toBeTypeOf("function");
  });

  it("filters the table to the active saved group during multi-select", () => {
    renderToStaticMarkup(
      React.createElement(ClassroomDashboardContent, {
        classroom: baseClassroom,
        isAttendanceMode: false,
        isSelectMultiple: true,
        groupFilter: "group-1",
        visibleStudentIds: ["other-student"],
        selectedStudentIds: ["other-student"],
        onStudentClick: vi.fn(),
        onHistoryStudent: vi.fn(),
      })
    );

    const props = mockClassroomTableSpy.mock.calls[0][0] as {
      students: unknown[];
      isSelectMultiple: boolean;
      selectedStudentIds: string[];
    };
    expect(props.students).toEqual([]);
    expect(props.isSelectMultiple).toBe(true);
    expect(props.selectedStudentIds).toEqual(["other-student"]);
  });
});
