import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ClassroomDashboardToolbar } from "@/components/classroom/classroom-dashboard-toolbar";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

const mockAddStudentDialogSpy = vi.fn();

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => React.createElement("img", props),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: { children: React.ReactNode }) =>
    React.createElement("button", props, children),
}));

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
  DropdownMenuItem: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
  DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
  DropdownMenuSeparator: () => React.createElement("hr"),
}));

vi.mock("@/components/classroom/add-student-dialog", () => ({
  AddStudentDialog: (props: unknown) => {
    mockAddStudentDialogSpy(props);
    return React.createElement("div");
  },
}));

vi.mock("@/components/classroom/student-logins-dialog", () => ({
  StudentLoginsDialog: () => null,
}));

vi.mock("@/components/classroom/classroom-basics-dialog", () => ({
  ClassroomBasicsDialog: () => null,
}));

const baseClassroom: ClassroomDashboardViewModel = {
  id: "class-1",
  teacherId: "teacher-1",
  name: "Class 1",
  emoji: "🏫",
  image: null,
  theme: "from-sky-500 to-indigo-500",
  grade: "P6",
  quizReviewMode: "after_each",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  students: [],
  skills: [],
  assignments: [],
};

describe("classroom dashboard toolbar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes classroom slices into extracted toolbar dialogs", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ClassroomDashboardToolbar, {
        t: (key: string) => key,
        classroom: baseClassroom,
        onlineStudentIds: new Set<string>(),
        isConnected: true,
        mobileToolbarOpen: true,
        onToggleMobileToolbar: vi.fn(),
        onOpenTimer: vi.fn(),
        onOpenRandomPicker: vi.fn(),
        onOpenGroupMaker: vi.fn(),
        onStudentsAdded: vi.fn(),
        onOpenStudentManager: vi.fn(),
        onOpenLineManager: vi.fn(),
        onOpenSettings: vi.fn(),
      })
    );

    expect(mockAddStudentDialogSpy).toHaveBeenCalled();
    expect((mockAddStudentDialogSpy.mock.calls[0][0] as { classId: string }).classId).toBe("class-1");
    expect(markup).not.toContain("assignmentShortLabel");
    expect(markup).toContain("classroomToolsMenu");
    expect(markup).toContain("randomPicker");
    expect(markup).toContain("classroomManageMenu");
    expect(markup).toContain("classroomManageLine");
    expect(markup).toContain("openSettings");
    expect(markup).not.toContain(">random<");
    expect(markup).not.toContain(">takeAttendance<");
    expect(markup).not.toContain(">grid<");
    expect(markup).not.toContain(">table<");
    expect(markup).not.toContain("selectMultipleStudents");
  });
});
