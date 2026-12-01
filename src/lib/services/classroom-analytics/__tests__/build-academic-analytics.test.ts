import { describe, expect, it } from "vitest";
import { buildClassroomAcademicAnalytics } from "@/lib/services/classroom-analytics/build-academic-analytics";
import type { ClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

const assignments = [
  { id: "work-1", type: "standard", maxScore: 10, passScore: 5, checklists: null },
  { id: "exam-1", type: "standard", maxScore: 20, passScore: 10, checklists: null },
];

function config(missingScorePolicy: "exclude" | "zero"): ClassroomAcademicConfig {
  return {
    version: 1,
    academicYear: "2570",
    activeTermId: "term-1",
    terms: [{ id: "term-1", name: "Term 1" }],
    categories: [
      { id: "work", name: "Work", weight: 60 },
      { id: "exam", name: "Exam", weight: 40 },
    ],
    gradeBands: [
      { label: "A", minPercent: 80 },
      { label: "F", minPercent: 0 },
    ],
    assignmentMappings: {
      "work-1": { termId: "term-1", categoryId: "work" },
      "exam-1": { termId: "term-1", categoryId: "exam" },
    },
    missingScorePolicy,
    calculationStatus: "draft",
  };
}

describe("weighted classroom academic preview", () => {
  it("excludes future work that is not due yet", () => {
    const futureAssignments = assignments.map((assignment) => assignment.id === "exam-1"
      ? { ...assignment, deadline: new Date("2026-02-01T00:00:00.000Z") }
      : assignment);
    const result = buildClassroomAcademicAnalytics({
      assignments: futureAssignments,
      students: [{
        id: "student-1",
        name: "Alice",
        nickname: null,
        submissions: [{ assignmentId: "work-1", score: 8 }],
      }],
      pendingReviewCount: 0,
      config: config("exclude"),
      asOf: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(result.gradePreview.students[0]).toEqual(expect.objectContaining({
      weightedPercent: 80,
      gradeLabel: "A",
      missingMappedCount: 1,
    }));
  });

  it("counts missing work as zero after its deadline or when it has no deadline", () => {
    const result = buildClassroomAcademicAnalytics({
      assignments,
      students: [{
        id: "student-1",
        name: "Alice",
        nickname: null,
        submissions: [{ assignmentId: "work-1", score: 8 }],
      }],
      pendingReviewCount: 0,
      config: config("exclude"),
      asOf: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(result.gradePreview.students[0]).toEqual(expect.objectContaining({
      weightedPercent: 48,
      gradeLabel: "F",
      missingMappedCount: 1,
    }));
    expect(result.academicStudentStats[0].averagePercent).toBe(40);
  });

  it("counts missing mapped work as zero only when the teacher selects that policy", () => {
    const result = buildClassroomAcademicAnalytics({
      assignments,
      students: [{
        id: "student-1",
        name: "Alice",
        nickname: null,
        submissions: [{ assignmentId: "work-1", score: 8 }],
      }],
      pendingReviewCount: 0,
      config: config("zero"),
    });

    expect(result.gradePreview.students[0]).toEqual(expect.objectContaining({
      weightedPercent: 48,
      gradeLabel: "F",
      missingMappedCount: 1,
    }));
    expect(result.gradePreview.classAveragePercent).toBe(48);
  });

  it("excludes untracked work from missing counts and averages", () => {
    const trackedOnlyConfig = config("exclude");
    delete trackedOnlyConfig.assignmentMappings["exam-1"];
    const result = buildClassroomAcademicAnalytics({
      assignments,
      students: [{
        id: "student-1",
        name: "Alice",
        nickname: null,
        submissions: [{ assignmentId: "work-1", score: 8 }],
      }],
      pendingReviewCount: 0,
      config: trackedOnlyConfig,
      asOf: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(result.academicSummary).toEqual(expect.objectContaining({
      assignmentCount: 1,
      missingSubmissionCount: 0,
      classAveragePercent: 80,
    }));
    expect(result.academicStudentStats[0]).toEqual(expect.objectContaining({
      submittedCount: 1,
      totalAssignments: 1,
      missingCount: 0,
      averagePercent: 80,
    }));
  });

  it("includes all five due mapped assignments in the grade denominator", () => {
    const fiveAssignments = Array.from({ length: 5 }, (_, index) => ({
      id: `work-${index + 1}`,
      type: "standard",
      maxScore: 10,
      passScore: 5,
      checklists: null,
    }));
    const fiveWorkConfig: ClassroomAcademicConfig = {
      ...config("exclude"),
      categories: [{ id: "work", name: "Work", weight: 100 }],
      assignmentMappings: Object.fromEntries(
        fiveAssignments.map((assignment) => [assignment.id, { termId: "term-1", categoryId: "work" }])
      ),
    };

    const result = buildClassroomAcademicAnalytics({
      assignments: fiveAssignments,
      students: [
        {
          id: "student-a",
          name: "A",
          nickname: null,
          submissions: [
            { assignmentId: "work-1", score: 10 },
            { assignmentId: "work-2", score: 8 },
          ],
        },
        {
          id: "student-b",
          name: "B",
          nickname: null,
          submissions: [
            { assignmentId: "work-1", score: 8 },
            { assignmentId: "work-2", score: 5 },
          ],
        },
      ],
      pendingReviewCount: 0,
      config: fiveWorkConfig,
      asOf: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(result.gradePreview.students).toEqual([
      expect.objectContaining({ id: "student-a", weightedPercent: 36, gradeLabel: "F", missingMappedCount: 3 }),
      expect.objectContaining({ id: "student-b", weightedPercent: 26, gradeLabel: "F", missingMappedCount: 3 }),
    ]);
    expect(result.gradePreview.classAveragePercent).toBe(31);
  });
});
