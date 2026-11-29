import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockCreateDraft = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/services/classroom-gradebook/create-google-gradebook-import-draft", () => ({
  createGoogleGradebookImportDraft: mockCreateDraft,
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

const payload = {
  diffRevision: "d".repeat(64),
  selected: [{ studentId: "student-1", assignmentId: "assignment-1" }],
};

describe("classroom Google Sheets import draft route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
  });

  it("requires authentication before accepting a selection", async () => {
    mockRequireSessionUser.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(payload) }), { params: Promise.resolve({ id: "class-1" }) });
    expect(response.status).toBe(401);
    expect(mockCreateDraft).not.toHaveBeenCalled();
  });

  it("returns conflict when the server recomputes a different Diff", async () => {
    mockCreateDraft.mockResolvedValueOnce({ ok: false, code: "IMPORT_DIFF_STALE" });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }), { params: Promise.resolve({ id: "class-1" }) });
    expect(response.status).toBe(409);
  });

  it("returns a sanitized draft without the selected score snapshot", async () => {
    mockCreateDraft.mockResolvedValueOnce({
      ok: true,
      idempotent: false,
      draft: { id: "draft-1", status: "DRAFT", diffRevision: payload.diffRevision, changeCount: 1, expiresAt: new Date("2026-11-29T01:00:00Z"), selectedChanges: [{ sheetScore: 8 }] },
    });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }), { params: Promise.resolve({ id: "class-1" }) });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.draft).toEqual(expect.objectContaining({ id: "draft-1", changeCount: 1 }));
    expect(body.draft.selectedChanges).toBeUndefined();
  });
});
