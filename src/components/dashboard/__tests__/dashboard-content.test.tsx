import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardContent } from "@/components/dashboard/dashboard-content";

vi.mock("@/components/providers/language-provider", () => ({
  useLanguage: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("@/components/dashboard/dashboard-kpi-row", () => ({
  DashboardKpiRow: () => React.createElement("div", { "data-testid": "kpis" }),
}));
vi.mock("@/components/dashboard/dashboard-continue-working", () => ({
  DashboardContinueWorking: () => React.createElement("div", { "data-testid": "continue" }),
}));
vi.mock("@/components/dashboard/quick-actions", () => ({
  QuickActions: () => React.createElement("div", null, "Student portal"),
}));

describe("teacher dashboard content", () => {
  it("shows teacher work areas and real navigation destinations", () => {
    const html = renderToStaticMarkup(
      <DashboardContent role="TEACHER" displayName="A. Teacher" summary={null} overview={{
        generatedAt: "2026-12-02T00:00:00.000Z",
        totals: { classroomCount: 0, studentCount: 0, classroomsMissingAttendanceToday: 0, missingSubmissionSlots: 0 },
        classrooms: [{
          id: "class-1",
          name: "Class 1",
          emoji: null,
          grade: null,
          studentCount: 0,
          missingAttendanceToday: false,
          missingSubmissionSlots: 0,
        }],
        recentAssignments: [{
          id: "assignment-1",
          classId: "class-1",
          classroomName: "Class 1",
          name: "Unit 1",
          type: "QUIZ",
          deadline: "2026-12-04T00:00:00.000Z",
          createdAt: "2026-12-01T00:00:00.000Z",
          missingSubmissions: 2,
        }],
      }} news={[]} />
    );

    expect(html).toContain("/dashboard/create-set");
    expect(html).toContain("/dashboard/classrooms");
    expect(html).toContain("/dashboard/lessons");
    expect(html).toContain("/dashboard/reports");
    expect(html).toContain("teacherDashboardAssignmentsFollowUp");
    expect(html).toContain("assignmentCommandBadgeDueSoon");
    expect(html).toContain("teacherDashboardAllCaughtUp");
    expect(html).not.toContain("Student portal");
  });

  it("keeps student dashboard content on the student path", () => {
    const html = renderToStaticMarkup(
      <DashboardContent role="STUDENT" displayName={null} summary={null} overview={null} news={[]} />
    );

    expect(html).toContain("Student portal");
    expect(html).not.toContain("teacherDashboardPrimaryAction");
  });
});
