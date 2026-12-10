import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetWorkspace = vi.fn();
const mockWriteSnapshot = vi.fn();
const mockJobFindUnique = vi.fn();
const mockJobFindFirst = vi.fn();
const mockJobCreate = vi.fn();
const mockJobUpdate = vi.fn();
const mockJobUpdateMany = vi.fn();
const mockWorkbookUpdate = vi.fn();
const mockWorkbookUpdateMany = vi.fn();
const mockTransaction = vi.fn();

vi.mock("@/lib/api-handlers/classroom-gradebook-sheet/handler", () => ({
  getClassroomGradebookWorkspace: mockGetWorkspace,
}));
vi.mock("@/lib/google-workspace/google-workspace-client", () => ({
  writeGoogleGradebookSnapshot: mockWriteSnapshot,
}));
vi.mock("@/lib/db", () => ({
  db: {
    gradebookSheetSyncJob: {
      findUnique: mockJobFindUnique,
      findFirst: mockJobFindFirst,
      create: mockJobCreate,
      update: mockJobUpdate,
      updateMany: mockJobUpdateMany,
    },
    classroomGradebookSheet: {
      update: mockWorkbookUpdate,
      updateMany: mockWorkbookUpdateMany,
    },
    $transaction: mockTransaction,
  },
}));

const sourceRevision = "a".repeat(64);
const preview = {
  ready: true,
  blockingReasons: [],
  sourceRevision,
  generatedAt: "2026-11-29T00:00:00Z",
  classroom: { id: "class-1", name: "ม.1/1" },
  academicYear: "2570",
  term: { id: "term-1", name: "ภาคเรียนที่ 1" },
  formulaStatus: "active",
  missingScorePolicy: "exclude",
  mappedAssignmentCount: 1,
  classAveragePercent: 80,
  columns: [{ assignmentId: "work-1", name: "Work", categoryId: "work", categoryName: "งาน", maxScore: 10 }],
  rows: [{
    studentId: "student-1",
    order: 1,
    name: "Alpha",
    nickname: null,
    scores: [{ assignmentId: "work-1", score: 8 }],
    weightedPercent: 80,
    gradeLabel: "A",
    missingMappedCount: 0,
  }],
};
const workspace = {
  connected: true,
  connection: { email: "teacher@example.com", status: "ACTIVE" },
  workbook: {
    id: "workbook-1",
    spreadsheetId: "sheet-1",
    title: "Gradebook",
    url: "https://example.test/sheet-1",
    sheets: [],
    syncRevision: 0,
    lastSyncedSourceRevision: null,
    lastSyncedAt: null,
    status: "LINKED",
    updatedAt: new Date(),
  },
  availableSpreadsheets: [],
  filesError: null,
  preview,
};

describe("confirmed Google gradebook sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetWorkspace.mockResolvedValue(workspace);
    mockJobFindFirst.mockResolvedValue(null);
    mockJobCreate.mockResolvedValue({
      id: "job-1",
      status: "PENDING",
      sourceRevision,
      targetRevision: 0,
      attempts: 0,
    });
    mockJobUpdateMany.mockResolvedValue({ count: 1 });
    mockWorkbookUpdateMany.mockResolvedValue({ count: 1 });
    mockJobUpdate.mockResolvedValue({});
    mockWorkbookUpdate.mockResolvedValue({});
    mockTransaction.mockResolvedValue([]);
    mockWriteSnapshot.mockResolvedValue({
      spreadsheetId: "sheet-1",
      verifiedSourceRevision: sourceRevision,
      verifiedJobKey: "verified-job-key",
    });
  });

  it("rejects a stale preview before creating a sync job", async () => {
    const { confirmGoogleGradebookSync } = await import("@/lib/services/classroom-gradebook/sync-google-gradebook");
    const result = await confirmGoogleGradebookSync({ classroomId: "class-1", userId: "teacher-1", sourceRevision: "b".repeat(64) });
    expect(result).toEqual(expect.objectContaining({ ok: false, code: "GRADEBOOK_PREVIEW_STALE" }));
    expect(mockJobCreate).not.toHaveBeenCalled();
    expect(mockWriteSnapshot).not.toHaveBeenCalled();
  });

  it("writes, verifies, and commits exactly one revision", async () => {
    const succeeded = {
      id: "job-1",
      status: "SUCCEEDED",
      sourceRevision,
      targetRevision: 1,
      completedAt: new Date(),
    };
    mockJobFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(succeeded);
    const { confirmGoogleGradebookSync } = await import("@/lib/services/classroom-gradebook/sync-google-gradebook");
    const result = await confirmGoogleGradebookSync({ classroomId: "class-1", userId: "teacher-1", sourceRevision });

    expect(result).toEqual(expect.objectContaining({ ok: true, idempotent: false }));
    expect(mockWriteSnapshot).toHaveBeenCalledWith("teacher-1", expect.objectContaining({
      spreadsheetId: "sheet-1",
      sourceRevision,
      scores: expect.arrayContaining([["StudentID", "Number", "Name", "Nickname", "Work", "WeightedPercent", "Grade", "MissingCount"]]),
    }));
    expect(mockTransaction).toHaveBeenCalledTimes(1);
  });

  it("returns an already successful job without writing the same revision again", async () => {
    mockJobFindUnique.mockResolvedValueOnce({
      id: "job-1",
      status: "SUCCEEDED",
      sourceRevision,
      targetRevision: 1,
      completedAt: new Date(),
    });
    const { confirmGoogleGradebookSync } = await import("@/lib/services/classroom-gradebook/sync-google-gradebook");
    const result = await confirmGoogleGradebookSync({ classroomId: "class-1", userId: "teacher-1", sourceRevision });

    expect(result).toEqual(expect.objectContaining({ ok: true, idempotent: true }));
    expect(mockWriteSnapshot).not.toHaveBeenCalled();
  });

  it("sends the last successful snapshot as the overwrite guard", async () => {
    const updatedWorkspace = {
      ...workspace,
      workbook: { ...workspace.workbook, syncRevision: 1, lastSyncedSourceRevision: "old-revision" },
    };
    mockGetWorkspace.mockResolvedValue(updatedWorkspace);
    mockJobFindFirst.mockResolvedValue({
      sourceRevision: "old-revision",
      idempotencyKey: "old-job",
      targetRevision: 1,
      snapshot: preview,
      result: { syncedAt: "2026-11-29T00:00:00Z" },
    });
    mockJobFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "job-1", status: "SUCCEEDED", sourceRevision });
    const { confirmGoogleGradebookSync } = await import("@/lib/services/classroom-gradebook/sync-google-gradebook");
    const result = await confirmGoogleGradebookSync({ classroomId: "class-1", userId: "teacher-1", sourceRevision });
    expect(result.ok).toBe(true);
    expect(mockJobFindFirst).toHaveBeenCalledWith({ where: { workbookId: "workbook-1", targetRevision: 1, status: "SUCCEEDED" } });
    expect(mockWriteSnapshot).toHaveBeenCalledWith("teacher-1", expect.objectContaining({
      previousExport: expect.objectContaining({
        sourceRevision: "old-revision",
        jobKey: "old-job",
        scores: expect.arrayContaining([["StudentID", "Number", "Name", "Nickname", "Work", "WeightedPercent", "Grade", "MissingCount"]]),
      }),
    }));
  });
});
