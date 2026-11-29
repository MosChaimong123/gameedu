import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClassroomFindFirst = vi.fn();
const mockDraftFindFirst = vi.fn();
const mockDraftUpdateMany = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    classroom: { findFirst: mockClassroomFindFirst },
    gradebookSheetImportDraft: { findFirst: mockDraftFindFirst, updateMany: mockDraftUpdateMany },
  },
}));

describe("cancel Google gradebook import draft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClassroomFindFirst.mockResolvedValue({ gradebookSheet: { id: "workbook-1" } });
    mockDraftFindFirst.mockResolvedValue({ id: "draft-1", status: "DRAFT" });
    mockDraftUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("scopes the draft to the classroom owner and workbook", async () => {
    const { cancelGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/cancel-google-gradebook-import-draft");
    const result = await cancelGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", draftId: "draft-1" });
    expect(result).toEqual({ ok: true, idempotent: false });
    expect(mockDraftFindFirst).toHaveBeenCalledWith({ where: { id: "draft-1", workbookId: "workbook-1", requestedById: "teacher-1" }, select: { id: true, status: true } });
    expect(mockDraftUpdateMany).toHaveBeenCalledWith({ where: { id: "draft-1", status: "DRAFT" }, data: { status: "CANCELLED" } });
  });

  it("does not cancel an already applied draft", async () => {
    mockDraftFindFirst.mockResolvedValueOnce({ id: "draft-1", status: "APPLIED" });
    const { cancelGoogleGradebookImportDraft } = await import("@/lib/services/classroom-gradebook/cancel-google-gradebook-import-draft");
    const result = await cancelGoogleGradebookImportDraft({ classroomId: "class-1", userId: "teacher-1", draftId: "draft-1" });
    expect(result).toEqual({ ok: false, code: "IMPORT_DRAFT_NOT_CANCELLABLE" });
    expect(mockDraftUpdateMany).not.toHaveBeenCalled();
  });
});
