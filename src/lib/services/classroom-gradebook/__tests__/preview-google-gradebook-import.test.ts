import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetWorkspace = vi.fn();
const mockReadSnapshot = vi.fn();

vi.mock("@/lib/api-handlers/classroom-gradebook-sheet/handler", () => ({
  getClassroomGradebookWorkspace: mockGetWorkspace,
}));
vi.mock("@/lib/google-workspace/google-workspace-client", () => ({
  readGoogleGradebookSnapshot: mockReadSnapshot,
}));

const sourceRevision = "a".repeat(64);
const workspace = {
  connected: true,
  workbook: {
    spreadsheetId: "sheet-1",
    lastSyncedSourceRevision: sourceRevision,
  },
  preview: {
    sourceRevision,
    columns: [
      { assignmentId: "assignment-a", name: "งาน A", maxScore: 10 },
      { assignmentId: "assignment-b", name: "งาน B", maxScore: 10 },
      { assignmentId: "assignment-c", name: "งาน C", maxScore: 10 },
    ],
    rows: [{
      studentId: "student-1",
      name: "Alpha",
      scores: [
        { assignmentId: "assignment-a", score: null },
        { assignmentId: "assignment-b", score: 5 },
        { assignmentId: "assignment-c", score: 3 },
      ],
    }],
  },
};

describe("Google gradebook import preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetWorkspace.mockResolvedValue(workspace);
    mockReadSnapshot.mockResolvedValue({
      scores: [
        ["StudentID", "Number", "Name", "Nickname", "งาน A", "งาน B", "งาน C", "Ghost"],
        ["student-1", 1, "Alpha", "", 8, 7, "", 4],
        ["unknown-student", 2, "Ghost", "", 1, 2, 3, 4],
      ],
      assignments: [
        ["AssignmentID", "Name", "CategoryID", "Category", "MaxScore"],
        ["assignment-a", "งาน A"],
        ["assignment-b", "งาน B"],
        ["assignment-c", "งาน C"],
        ["unknown-assignment", "Ghost"],
      ],
      metadata: [
        ["SchemaVersion", 1],
        ["ClassroomID", "class-1"],
        ["SourceRevision", sourceRevision],
      ],
    });
  });

  it("classifies added, changed, deleted, and unknown sheet values without writing scores", async () => {
    const { previewGoogleGradebookImport } = await import("@/lib/services/classroom-gradebook/preview-google-gradebook-import");
    const result = await previewGoogleGradebookImport({ classroomId: "class-1", userId: "teacher-1" });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.counts).toEqual({ added: 1, changed: 1, deleted: 1, unknown: 2, unchanged: 0 });
    expect(result.preview.changes.map((change) => change.kind)).toEqual(["ADDED", "CHANGED", "DELETED"]);
    expect(result.preview.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining([
      "ASSIGNMENT_UNKNOWN",
      "STUDENT_UNKNOWN",
    ]));
    expect(result.preview.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "ASSIGNMENT_UNKNOWN", assignmentName: "Ghost" }),
      expect.objectContaining({ code: "STUDENT_UNKNOWN", studentName: "Ghost", row: 3 }),
    ]));
    expect(result.preview.canApply).toBe(false);
  });

  it("rejects a workbook whose metadata belongs to another classroom", async () => {
    mockReadSnapshot.mockResolvedValueOnce({
      scores: [["StudentID", "Number", "Name", "Nickname"]],
      assignments: [["AssignmentID", "Name"]],
      metadata: [["SchemaVersion", 1], ["ClassroomID", "class-2"]],
    });
    const { previewGoogleGradebookImport } = await import("@/lib/services/classroom-gradebook/preview-google-gradebook-import");
    const result = await previewGoogleGradebookImport({ classroomId: "class-1", userId: "teacher-1" });
    expect(result).toEqual({ ok: false, code: "GRADEBOOK_SHEET_IDENTITY_MISMATCH" });
  });

  it("rejects scores outside the assignment maximum as issues instead of changes", async () => {
    const snapshot = await mockReadSnapshot();
    snapshot.scores[1][4] = 99;
    snapshot.scores = snapshot.scores.slice(0, 2);
    snapshot.assignments = snapshot.assignments.slice(0, 4);
    mockReadSnapshot.mockResolvedValueOnce(snapshot);
    const { previewGoogleGradebookImport } = await import("@/lib/services/classroom-gradebook/preview-google-gradebook-import");
    const result = await previewGoogleGradebookImport({ classroomId: "class-1", userId: "teacher-1" });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "SCORE_OUT_OF_RANGE", studentId: "student-1", studentName: "Alpha", assignmentId: "assignment-a", assignmentName: "งาน A", sheetValue: 99 }),
    ]));
    expect(result.preview.changes).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ assignmentId: "assignment-a" }),
    ]));
  });

  it("keeps checklist-style columns read-only because aggregate scores cannot recreate a bitmask", async () => {
    mockGetWorkspace.mockResolvedValueOnce({
      ...workspace,
      preview: {
        ...workspace.preview,
        columns: workspace.preview.columns.map((column, index) => ({
          ...column,
          importMode: index === 0 ? "READ_ONLY" : "SCORE",
        })),
      },
    });
    const snapshot = await mockReadSnapshot();
    snapshot.scores = snapshot.scores.slice(0, 2);
    snapshot.assignments = snapshot.assignments.slice(0, 4);
    mockReadSnapshot.mockResolvedValueOnce(snapshot);
    const { previewGoogleGradebookImport } = await import("@/lib/services/classroom-gradebook/preview-google-gradebook-import");
    const result = await previewGoogleGradebookImport({ classroomId: "class-1", userId: "teacher-1" });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "ASSIGNMENT_IMPORT_UNSUPPORTED", assignmentId: "assignment-a" }),
    ]));
    expect(result.preview.changes).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ assignmentId: "assignment-a" }),
    ]));
  });
});
