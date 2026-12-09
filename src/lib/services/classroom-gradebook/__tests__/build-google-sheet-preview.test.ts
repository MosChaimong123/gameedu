import { describe, expect, it } from "vitest";
import { buildGoogleSheetGradebookPreview } from "@/lib/services/classroom-gradebook/build-google-sheet-preview";
import type { ClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

const config: ClassroomAcademicConfig = {
  version: 1,
  academicYear: "2570",
  activeTermId: "term-1",
  terms: [
    { id: "term-1", name: "ภาคเรียนที่ 1" },
    { id: "term-2", name: "ภาคเรียนที่ 2" },
  ],
  categories: [{ id: "work", name: "งาน", weight: 100 }],
  gradeBands: [{ label: "A", minPercent: 80 }, { label: "F", minPercent: 0 }],
  assignmentMappings: {
    "work-1": { termId: "term-1", categoryId: "work" },
    "check-1": { termId: "term-1", categoryId: "work" },
  },
  missingScorePolicy: "exclude",
  calculationStatus: "active",
};

const assignments = [
  { id: "work-1", name: "งานเขียน", type: "standard", maxScore: 10, passScore: 5, visible: true, checklists: null },
  { id: "check-1", name: "การนำเสนอ", type: "checklist", maxScore: 10, passScore: 5, visible: true, checklists: [{ points: 5 }, { points: 5 }] },
];

const students = [
  { id: "student-2", name: "Beta", nickname: null, order: 2, submissions: [{ assignmentId: "work-1", score: 8 }] },
  { id: "student-1", name: "Alpha", nickname: "A", order: 1, submissions: [{ assignmentId: "work-1", score: 10 }, { assignmentId: "check-1", score: 3 }] },
];

function build(overrides: Partial<{ config: ClassroomAcademicConfig; students: typeof students; assignments: typeof assignments }> = {}) {
  return buildGoogleSheetGradebookPreview({
    classroomId: "class-1",
    classroomName: "ม.1/1",
    assignments: overrides.assignments ?? assignments,
    students: overrides.students ?? students,
    config: overrides.config ?? config,
  });
}

describe("Google Sheet gradebook preview", () => {
  it("uses the active weighted formula and stable student ids", () => {
    const preview = build();
    expect(preview.ready).toBe(true);
    expect(preview.columns.map((column) => column.assignmentId)).toEqual(["work-1", "check-1"]);
    expect(preview.rows.map((row) => row.studentId)).toEqual(["student-1", "student-2"]);
    expect(preview.rows.map((row) => row.order)).toEqual([2, 3]);
    expect(preview.rows[0]).toEqual(expect.objectContaining({ weightedPercent: 100, gradeLabel: "A" }));
    expect(preview.rows[0].scores).toContainEqual({ assignmentId: "check-1", score: 10 });
  });

  it("allows raw score export while the weighted formula is still a draft", () => {
    const preview = build({ config: { ...config, calculationStatus: "draft" } });
    expect(preview.ready).toBe(true);
    expect(preview.columns).toHaveLength(2);
  });

  it("does not export untracked assignments", () => {
    const preview = build({ config: { ...config, assignmentMappings: {}, calculationStatus: "draft" } });
    expect(preview.ready).toBe(false);
    expect(preview.columns).toEqual([]);
    expect(preview.rows[0].scores).toEqual([]);
    expect(preview.blockingReasons).toContain("NO_ASSIGNMENTS");
  });

  it("blocks only when there is no visible score work to export", () => {
    const preview = build({ assignments: [] });
    expect(preview.ready).toBe(false);
    expect(preview.blockingReasons).toContain("NO_ASSIGNMENTS");
  });

  it("keeps the revision stable and changes it when a score changes", () => {
    const first = build();
    const second = build();
    const changed = build({
      students: students.map((student) => student.id === "student-2"
        ? { ...student, submissions: [{ assignmentId: "work-1", score: 9 }] }
        : student),
    });
    expect(second.sourceRevision).toBe(first.sourceRevision);
    expect(changed.sourceRevision).not.toBe(first.sourceRevision);
  });
});
