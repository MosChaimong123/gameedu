import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClassroomFindFirst = vi.fn();
const mockChangeFindMany = vi.fn();
const mockChangeGroupBy = vi.fn();
const mockUserFindMany = vi.fn();
const mockStudentFindMany = vi.fn();
const mockAssignmentFindMany = vi.fn();
const mockDraftFindMany = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    classroom: { findFirst: mockClassroomFindFirst },
    gradebookScoreChange: { findMany: mockChangeFindMany, groupBy: mockChangeGroupBy },
    user: { findMany: mockUserFindMany },
    student: { findMany: mockStudentFindMany },
    assignment: { findMany: mockAssignmentFindMany },
    gradebookSheetImportDraft: { findMany: mockDraftFindMany },
  },
}));

describe("classroom gradebook import history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClassroomFindFirst.mockResolvedValue({
      id: "class-1",
      gradebookSheet: { id: "workbook-1" },
      students: [{ id: "student-1", name: "Current student name" }],
      assignments: [{ id: "assignment-1", name: "Current work name" }],
    });
    mockUserFindMany.mockResolvedValue([{ id: "teacher-1", name: "Teacher", email: "teacher@example.com" }]);
    mockStudentFindMany.mockResolvedValue([{ id: "student-1", name: "Current student name" }]);
    mockAssignmentFindMany.mockResolvedValue([{ id: "assignment-1", name: "Current work name" }]);
    mockDraftFindMany.mockResolvedValue([]);
    mockChangeGroupBy.mockResolvedValue([
      { academicYear: "2569", termId: "term-1", termName: "ภาคเรียนที่ 1", changeKind: "ADDED", _count: { _all: 2 } },
      { academicYear: "2569", termId: "term-1", termName: "ภาคเรียนที่ 1", changeKind: "CHANGED", _count: { _all: 3 } },
    ]);
  });

  it("does not query history when the teacher does not own the classroom", async () => {
    mockClassroomFindFirst.mockResolvedValueOnce(null);
    const { getClassroomGradebookImportHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/import-history");
    const result = await getClassroomGradebookImportHistory({ classroomId: "class-1", userId: "teacher-2" });
    expect(result).toBeNull();
    expect(mockChangeFindMany).not.toHaveBeenCalled();
  });

  it("groups changes by draft and preserves names captured at apply time", async () => {
    mockChangeFindMany.mockResolvedValue([
      { id: "change-1", draftId: "draft-1", actorUserId: "teacher-1", studentId: "student-1", assignmentId: "assignment-1", changeKind: "ADDED", previousScore: null, newScore: 8, appliedAt: new Date("2026-11-29T01:00:00Z"), metadata: { studentName: "Original student", assignmentName: "Original work" } },
      { id: "change-2", draftId: "draft-1", actorUserId: "teacher-1", studentId: "student-1", assignmentId: "assignment-1", changeKind: "CHANGED", previousScore: 8, newScore: 9, appliedAt: new Date("2026-11-29T01:00:00Z"), metadata: null },
    ]);
    const { getClassroomGradebookImportHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/import-history");
    const result = await getClassroomGradebookImportHistory({ classroomId: "class-1", userId: "teacher-1", limit: 100 });

    expect(mockChangeFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { classroomId: "class-1" }, take: 101, orderBy: [{ appliedAt: "desc" }, { id: "desc" }] }));
    expect(result).toEqual(expect.objectContaining({ imports: [expect.objectContaining({
      draftId: "draft-1",
      actor: { id: "teacher-1", name: "Teacher", email: "teacher@example.com" },
      counts: { added: 1, changed: 1, deleted: 0, total: 2 },
      changes: [
        expect.objectContaining({ studentName: "Original student", assignmentName: "Original work" }),
        expect.objectContaining({ studentName: "Current student name", assignmentName: "Current work name" }),
      ],
    })], hasMore: false, nextCursor: null,
    filterOptions: expect.objectContaining({
      students: [{ id: "student-1", name: "Current student name" }],
      assignments: [{ id: "assignment-1", name: "Current work name" }],
      terms: [{ academicYear: "2569", termId: "term-1", termName: "ภาคเรียนที่ 1" }],
    }),
    stats: [{ academicYear: "2569", termId: "term-1", termName: "ภาคเรียนที่ 1", counts: { added: 2, changed: 3, deleted: 0, total: 5 } }],
    }));
  });

  it("applies student, assignment, change-kind, and term filters on the server", async () => {
    mockChangeFindMany.mockResolvedValue([]);
    const { getClassroomGradebookImportHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/import-history");
    await getClassroomGradebookImportHistory({
      classroomId: "class-1",
      userId: "teacher-1",
      studentId: "student-1",
      assignmentId: "assignment-1",
      changeKind: "CHANGED",
      academicYear: "2569",
      termId: "term-1",
    });
    expect(mockChangeFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        classroomId: "class-1",
        studentId: "student-1",
        assignmentId: "assignment-1",
        changeKind: "CHANGED",
        academicYear: "2569",
        termId: "term-1",
      },
    }));
  });

  it("filters legacy history whose term is unspecified", async () => {
    mockChangeFindMany.mockResolvedValue([]);
    const { getClassroomGradebookImportHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/import-history");
    await getClassroomGradebookImportHistory({
      classroomId: "class-1",
      userId: "teacher-1",
      academicYear: "2569",
      termUnspecified: true,
    });
    expect(mockChangeFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { classroomId: "class-1", academicYear: "2569", termId: null },
    }));
  });

  it("rejects malformed cursors before querying score history", async () => {
    const { getClassroomGradebookImportHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/import-history");
    const result = await getClassroomGradebookImportHistory({ classroomId: "class-1", userId: "teacher-1", cursor: "not-a-cursor" });
    expect(result).toEqual({ invalidCursor: true });
    expect(mockChangeFindMany).not.toHaveBeenCalled();
  });
});
