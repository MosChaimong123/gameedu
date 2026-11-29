import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDraftFindMany = vi.fn();
const mockDraftUpdateMany = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    gradebookSheetImportDraft: { findMany: mockDraftFindMany, updateMany: mockDraftUpdateMany },
  },
}));

describe("expire Google gradebook import drafts", () => {
  beforeEach(() => vi.clearAllMocks());

  it("updates only the bounded set of drafts that are still expired and active", async () => {
    mockDraftFindMany.mockResolvedValue([{ id: "draft-1" }, { id: "draft-2" }]);
    mockDraftUpdateMany.mockResolvedValue({ count: 2 });
    const now = new Date("2026-11-29T12:00:00Z");
    const { expireGoogleGradebookImportDrafts } = await import("@/lib/services/classroom-gradebook/expire-google-gradebook-import-drafts");
    const result = await expireGoogleGradebookImportDrafts({ now, batchSize: 2 });

    expect(mockDraftFindMany).toHaveBeenCalledWith({
      where: { status: "DRAFT", expiresAt: { lte: now } },
      orderBy: { expiresAt: "asc" },
      take: 2,
      select: { id: true },
    });
    expect(mockDraftUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: ["draft-1", "draft-2"] }, status: "DRAFT", expiresAt: { lte: now } },
      data: { status: "STALE" },
    });
    expect(result).toEqual({ scanned: 2, updated: 2, hasMore: true, asOf: now });
  });

  it("does not write when no draft is expired", async () => {
    mockDraftFindMany.mockResolvedValue([]);
    const { expireGoogleGradebookImportDrafts } = await import("@/lib/services/classroom-gradebook/expire-google-gradebook-import-drafts");
    const result = await expireGoogleGradebookImportDrafts({ now: new Date("2026-11-29T12:00:00Z") });
    expect(result).toEqual(expect.objectContaining({ scanned: 0, updated: 0, hasMore: false }));
    expect(mockDraftUpdateMany).not.toHaveBeenCalled();
  });
});
