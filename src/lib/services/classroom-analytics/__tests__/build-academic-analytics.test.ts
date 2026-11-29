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
  it("renormalizes available category weights when missing work is excluded", () => {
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
    });

    expect(result.gradePreview.students[0]).toEqual(expect.objectContaining({
      weightedPercent: 80,
      gradeLabel: "A",
      missingMappedCount: 1,
    }));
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
});
