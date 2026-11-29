import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPreviewImport = vi.fn();
const mockDraftFindUnique = vi.fn();
const mockDraftCreate = vi.fn();

vi.mock("@/lib/services/classroom-gradebook/preview-google-gradebook-import", () => ({
  previewGoogleGradebookImport: mockPreviewImport,
}));
vi.mock("@/lib/db", () => ({
  db: {
    gradebookSheetImportDraft: {
      findUnique: mockDraftFindUnique,
      create: mockDraftCreate,
    },
  },
}));

const diffRevision = "d".repeat(64);
const verifiedChange = {
  kind: "CHANGED",
  studentId: "student-1",
  studentName: "Alpha",
  assignmentId: "assignment-1",
  assignmentName: "Work",
  previousScore: 5,
  sheetScore: 8,
  maxScore: 10,
};

describe("Google gradebook import draft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPreviewImport.mockResolvedValue({
      ok: true,
      workbookId: "workbook-1",
      preview: {
        academicYear: "2569",
        term: { id: "term-1", name: "ภาคเรียนที่ 1" },
        diffRevision,
        currentSourceRevision: "a".repeat(64),
        remoteSourceRevision: "b".repeat(64),
        changes: [verifiedChange],
      },
    });
    mockDraftFindUnique.mockResolvedValue(null);
    mockDraftCreate.mockResolvedValue({
      id: "draft-1",
      status: "DRAFT",
      diffRevision,
      changeCount: 1,
      expiresAt: new Date("2026-11-29T01:00:00Z"),
    });
  });

  it("rejects duplicate selections before reading Google Sheets", async () => {
    const { createGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/create-google-gradebook-import-draft");
    const selected = [{ studentId: "student-1", assignmentId: "assignment-1" }, { studentId: "student-1", assignmentId: "assignment-1" }];
    const result = await createGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", diffRevision, selected });
    expect(result).toEqual({ ok: false, code: "IMPORT_SELECTION_INVALID" });
    expect(mockPreviewImport).not.toHaveBeenCalled();
  });

  it("rejects a stale client Diff before creating a draft", async () => {
    const { createGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/create-google-gradebook-import-draft");
    const result = await createGoogleGradebookImportDraft({
      classroomId: "class-1",
      userId: "teacher-1",
      diffRevision: "c".repeat(64),
      selected: [{ studentId: "student-1", assignmentId: "assignment-1" }],
    });
    expect(result).toEqual(expect.objectContaining({ ok: false, code: "IMPORT_DIFF_STALE" }));
    expect(mockDraftCreate).not.toHaveBeenCalled();
  });

  it("stores only server-verified changes in a short-lived draft", async () => {
    const { createGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/create-google-gradebook-import-draft");
    const result = await createGoogleGradebookImportDraft({
      classroomId: "class-1",
      userId: "teacher-1",
      diffRevision,
      selected: [{ studentId: "student-1", assignmentId: "assignment-1" }],
    });
    expect(result).toEqual(expect.objectContaining({ ok: true, idempotent: false }));
    expect(mockDraftCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      workbookId: "workbook-1",
      requestedById: "teacher-1",
      diffRevision,
      selectedChanges: [verifiedChange],
      changeCount: 1,
      status: "DRAFT",
      academicYear: "2569",
      termId: "term-1",
      termName: "ภาคเรียนที่ 1",
      expiresAt: expect.any(Date),
    }) });
  });

  it("returns the same draft when the verified selection is submitted again", async () => {
    mockDraftFindUnique.mockResolvedValueOnce({ id: "draft-1", status: "DRAFT", diffRevision, changeCount: 1 });
    const { createGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/create-google-gradebook-import-draft");
    const result = await createGoogleGradebookImportDraft({
      classroomId: "class-1",
      userId: "teacher-1",
      diffRevision,
      selected: [{ studentId: "student-1", assignmentId: "assignment-1" }],
    });
    expect(result).toEqual(expect.objectContaining({ ok: true, idempotent: true }));
    expect(mockDraftCreate).not.toHaveBeenCalled();
  });
});
