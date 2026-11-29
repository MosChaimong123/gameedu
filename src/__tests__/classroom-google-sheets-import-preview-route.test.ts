import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockPreviewImport = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/services/classroom-gradebook/preview-google-gradebook-import", () => ({
  previewGoogleGradebookImport: mockPreviewImport,
}));

describe("classroom Google Sheets import preview route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
  });

  it("requires an authenticated teacher", async () => {
    mockRequireSessionUser.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-preview/route");
    const response = await route.GET(new Request("http://localhost"), { params: Promise.resolve({ id: "class-1" }) });
    expect(response.status).toBe(401);
    expect(mockPreviewImport).not.toHaveBeenCalled();
  });

  it("returns a read-only diff preview", async () => {
    mockPreviewImport.mockResolvedValueOnce({
      ok: true,
      preview: { diffRevision: "revision-1", counts: { added: 1, changed: 0, deleted: 0, unknown: 0 }, changes: [], issues: [], canApply: false },
    });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-preview/route");
    const response = await route.GET(new Request("http://localhost"), { params: Promise.resolve({ id: "class-1" }) });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.canApply).toBe(false);
    expect(mockPreviewImport).toHaveBeenCalledWith({ classroomId: "class-1", userId: "teacher-1" });
  });

  it("rejects a sheet mapped to another classroom", async () => {
    mockPreviewImport.mockResolvedValueOnce({ ok: false, code: "GRADEBOOK_SHEET_IDENTITY_MISMATCH" });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-preview/route");
    const response = await route.GET(new Request("http://localhost"), { params: Promise.resolve({ id: "class-1" }) });
    expect(response.status).toBe(422);
  });
});
