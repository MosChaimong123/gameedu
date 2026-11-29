import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClassroomFindFirst = vi.fn();
const mockSyncJobFindMany = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    classroom: { findFirst: mockClassroomFindFirst },
    gradebookSheetSyncJob: { findMany: mockSyncJobFindMany },
  },
}));
vi.mock("@/lib/google-workspace/google-workspace-client", () => ({
  createGoogleGradebookSpreadsheet: vi.fn(),
  getGoogleSpreadsheetMetadata: vi.fn(),
  listAccessibleGoogleSpreadsheets: vi.fn(),
}));
vi.mock("@/lib/services/classroom-gradebook/build-google-sheet-preview", () => ({
  buildGoogleSheetGradebookPreview: vi.fn(),
}));

describe("Google gradebook sync history", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns null without querying jobs when the teacher does not own the classroom", async () => {
    mockClassroomFindFirst.mockResolvedValueOnce(null);
    const { getClassroomGradebookSyncHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/handler");
    const result = await getClassroomGradebookSyncHistory({ classroomId: "class-1", userId: "teacher-2" });

    expect(result).toBeNull();
    expect(mockClassroomFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "class-1", teacherId: "teacher-2" },
    }));
    expect(mockSyncJobFindMany).not.toHaveBeenCalled();
  });

  it("loads newest jobs only from the classroom workbook and caps the page size", async () => {
    mockClassroomFindFirst.mockResolvedValueOnce({ gradebookSheet: { id: "workbook-1" } });
    mockSyncJobFindMany.mockResolvedValueOnce([{ id: "job-1", status: "SUCCEEDED" }]);
    const { getClassroomGradebookSyncHistory } = await import("@/lib/api-handlers/classroom-gradebook-sheet/handler");
    const result = await getClassroomGradebookSyncHistory({ classroomId: "class-1", userId: "teacher-1", limit: 100 });

    expect(result).toEqual([{ id: "job-1", status: "SUCCEEDED" }]);
    expect(mockSyncJobFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { workbookId: "workbook-1" },
      orderBy: { createdAt: "desc" },
      take: 25,
    }));
  });
});
