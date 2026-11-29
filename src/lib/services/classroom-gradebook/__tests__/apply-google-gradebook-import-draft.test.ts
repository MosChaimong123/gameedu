import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClassroomFindFirst = vi.fn();
const mockDraftFindFirst = vi.fn();
const mockDraftUpdateMany = vi.fn();
const mockPreviewImport = vi.fn();
const mockTransaction = vi.fn();
const txDraftUpdateMany = vi.fn();
const txDraftUpdate = vi.fn();
const txAssignmentFindMany = vi.fn();
const txStudentFindMany = vi.fn();
const txSubmissionFindMany = vi.fn();
const txSubmissionCreate = vi.fn();
const txSubmissionUpdateMany = vi.fn();
const txSubmissionDeleteMany = vi.fn();
const txScoreChangeCreateMany = vi.fn();

const tx = {
  gradebookSheetImportDraft: { updateMany: txDraftUpdateMany, update: txDraftUpdate },
  assignment: { findMany: txAssignmentFindMany },
  student: { findMany: txStudentFindMany },
  assignmentSubmission: {
    findMany: txSubmissionFindMany,
    create: txSubmissionCreate,
    updateMany: txSubmissionUpdateMany,
    deleteMany: txSubmissionDeleteMany,
  },
  gradebookScoreChange: { createMany: txScoreChangeCreateMany },
};

vi.mock("@/lib/db", () => ({
  db: {
    classroom: { findFirst: mockClassroomFindFirst },
    gradebookSheetImportDraft: { findFirst: mockDraftFindFirst, updateMany: mockDraftUpdateMany },
    $transaction: mockTransaction,
  },
}));
vi.mock("@/lib/services/classroom-gradebook/preview-google-gradebook-import", () => ({
  previewGoogleGradebookImport: mockPreviewImport,
}));

const diffRevision = "d".repeat(64);
const sourceRevision = "s".repeat(64);
const changes = [
  { kind: "ADDED", studentId: "student-1", studentName: "Alpha", assignmentId: "assignment-1", assignmentName: "A", previousScore: null, sheetScore: 8, maxScore: 10, importMode: "SCORE" },
  { kind: "CHANGED", studentId: "student-1", studentName: "Alpha", assignmentId: "assignment-2", assignmentName: "B", previousScore: 5, sheetScore: 7, maxScore: 10, importMode: "SCORE" },
  { kind: "DELETED", studentId: "student-1", studentName: "Alpha", assignmentId: "assignment-3", assignmentName: "C", previousScore: 3, sheetScore: null, maxScore: 10, importMode: "SCORE" },
] as const;
const draft = {
  id: "draft-1",
  workbookId: "workbook-1",
  requestedById: "teacher-1",
  diffRevision,
  sourceRevision,
  remoteSourceRevision: sourceRevision,
  academicYear: "2569",
  termId: "term-1",
  termName: "ภาคเรียนที่ 1",
  selectedChanges: changes,
  changeCount: 3,
  status: "DRAFT",
  expiresAt: new Date("2030-01-01T00:00:00Z"),
  applyResult: null,
};

describe("apply Google gradebook import draft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClassroomFindFirst.mockResolvedValue({ gradebookSheet: { id: "workbook-1" } });
    mockDraftFindFirst.mockResolvedValue(draft);
    mockPreviewImport.mockResolvedValue({
      ok: true,
      workbookId: "workbook-1",
      preview: { diffRevision, currentSourceRevision: sourceRevision, changes },
    });
    mockTransaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx));
    txDraftUpdateMany.mockResolvedValue({ count: 1 });
    txAssignmentFindMany.mockResolvedValue(changes.map((change) => ({ id: change.assignmentId, type: "standard", maxScore: 10, checklists: null })));
    txStudentFindMany.mockResolvedValue([{ id: "student-1" }]);
    txSubmissionFindMany.mockResolvedValue([
      { id: "submission-2", studentId: "student-1", assignmentId: "assignment-2", score: 5, content: null, cheatingLogs: [], attemptStartedAt: null, quizCompletedAt: null },
      { id: "submission-3", studentId: "student-1", assignmentId: "assignment-3", score: 3, content: null, cheatingLogs: [], attemptStartedAt: null, quizCompletedAt: null },
    ]);
    txSubmissionCreate.mockResolvedValue({ id: "submission-1" });
    txSubmissionUpdateMany.mockResolvedValue({ count: 1 });
    txSubmissionDeleteMany.mockResolvedValue({ count: 1 });
    txScoreChangeCreateMany.mockResolvedValue({ count: 3 });
    txDraftUpdate.mockResolvedValue({});
    mockDraftUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("applies add, change, and safe delete with immutable audit rows in one transaction", async () => {
    const { applyGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/apply-google-gradebook-import-draft");
    const result = await applyGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", draftId: "draft-1", diffRevision });

    expect(result).toEqual(expect.objectContaining({ ok: true, idempotent: false, result: { added: 1, changed: 1, deleted: 1, total: 3 } }));
    expect(txSubmissionCreate).toHaveBeenCalledTimes(1);
    expect(txSubmissionUpdateMany).toHaveBeenCalledTimes(1);
    expect(txSubmissionDeleteMany).toHaveBeenCalledTimes(1);
    expect(txScoreChangeCreateMany).toHaveBeenCalledWith({ data: expect.arrayContaining([
      expect.objectContaining({ draftId: "draft-1", changeKind: "CHANGED", previousScore: 5, newScore: 7, academicYear: "2569", termId: "term-1", termName: "ภาคเรียนที่ 1" }),
    ]) });
    expect(txDraftUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "APPLIED" }) }));
  });

  it("returns the recorded result when the same draft was already applied", async () => {
    mockDraftFindFirst.mockResolvedValueOnce({ ...draft, status: "APPLIED", applyResult: { total: 3 } });
    const { applyGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/apply-google-gradebook-import-draft");
    const result = await applyGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", draftId: "draft-1", diffRevision });
    expect(result).toEqual(expect.objectContaining({ ok: true, idempotent: true, result: { total: 3 } }));
    expect(mockPreviewImport).not.toHaveBeenCalled();
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("rolls back when a score changed after the draft was verified", async () => {
    txSubmissionFindMany.mockResolvedValueOnce([
      { id: "submission-2", studentId: "student-1", assignmentId: "assignment-2", score: 9, content: null, cheatingLogs: [], attemptStartedAt: null, quizCompletedAt: null },
      { id: "submission-3", studentId: "student-1", assignmentId: "assignment-3", score: 3, content: null, cheatingLogs: [], attemptStartedAt: null, quizCompletedAt: null },
    ]);
    const { applyGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/apply-google-gradebook-import-draft");
    const result = await applyGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", draftId: "draft-1", diffRevision });
    expect(result).toEqual({ ok: false, code: "IMPORT_SCORE_CHANGED" });
    expect(txSubmissionCreate).not.toHaveBeenCalled();
    expect(mockDraftUpdateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "STALE" } }));
  });

  it("refuses to delete a submission that contains student work", async () => {
    txSubmissionFindMany.mockResolvedValueOnce([
      { id: "submission-2", studentId: "student-1", assignmentId: "assignment-2", score: 5, content: null, cheatingLogs: [], attemptStartedAt: null, quizCompletedAt: null },
      { id: "submission-3", studentId: "student-1", assignmentId: "assignment-3", score: 3, content: "student answer", cheatingLogs: [], attemptStartedAt: null, quizCompletedAt: null },
    ]);
    const { applyGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/apply-google-gradebook-import-draft");
    const result = await applyGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", draftId: "draft-1", diffRevision });
    expect(result).toEqual({ ok: false, code: "IMPORT_DELETE_HAS_SUBMISSION_CONTENT" });
    expect(txSubmissionDeleteMany).not.toHaveBeenCalled();
  });
});
