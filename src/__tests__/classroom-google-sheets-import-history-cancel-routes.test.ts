import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockGetHistory = vi.fn();
const mockCancelDraft = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/api-handlers/classroom-gradebook-sheet/import-history", () => ({ getClassroomGradebookImportHistory: mockGetHistory }));
vi.mock("@/lib/services/classroom-gradebook/cancel-google-gradebook-import-draft", () => ({ cancelGoogleGradebookImportDraft: mockCancelDraft }));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

describe("classroom Google Sheets import history and cancel routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
  });

  it("returns only ownership-scoped import history", async () => {
    mockGetHistory.mockResolvedValueOnce({ invalidCursor: false, imports: [{ draftId: "draft-1", changes: [] }], drafts: [], nextCursor: null, hasMore: false });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-history/route");
    const response = await route.GET(new Request("http://localhost?limit=100"), { params: Promise.resolve({ id: "class-1" }) });
    expect(response.status).toBe(200);
    expect(mockGetHistory).toHaveBeenCalledWith({ classroomId: "class-1", userId: "teacher-1", limit: 100 });
  });

  it("requires authentication before cancelling a draft", async () => {
    mockRequireSessionUser.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/[draftId]/route");
    const response = await route.DELETE(new Request("http://localhost", { method: "DELETE" }), { params: Promise.resolve({ id: "class-1", draftId: "draft-1" }) });
    expect(response.status).toBe(401);
    expect(mockCancelDraft).not.toHaveBeenCalled();
  });

  it("returns conflict when a draft changed status during cancellation", async () => {
    mockCancelDraft.mockResolvedValueOnce({ ok: false, code: "IMPORT_DRAFT_CONFLICT" });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/[draftId]/route");
    const response = await route.DELETE(new Request("http://localhost", { method: "DELETE" }), { params: Promise.resolve({ id: "class-1", draftId: "draft-1" }) });
    expect(response.status).toBe(409);
  });
});
