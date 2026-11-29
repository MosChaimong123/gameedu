import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockApplyDraft = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/services/classroom-gradebook/apply-google-gradebook-import-draft", () => ({
  applyGoogleGradebookImportDraft: mockApplyDraft,
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

const payload = { confirm: true, diffRevision: "d".repeat(64) };

describe("classroom Google Sheets import apply route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
  });

  it("requires authentication and explicit confirmation", async () => {
    mockRequireSessionUser.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/[draftId]/apply/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(payload) }), { params: Promise.resolve({ id: "class-1", draftId: "draft-1" }) });
    expect(response.status).toBe(401);
    expect(mockApplyDraft).not.toHaveBeenCalled();
  });

  it("returns conflict when current scores no longer match the draft", async () => {
    mockApplyDraft.mockResolvedValueOnce({ ok: false, code: "IMPORT_SCORE_CHANGED" });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/[draftId]/apply/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }), { params: Promise.resolve({ id: "class-1", draftId: "draft-1" }) });
    expect(response.status).toBe(409);
  });

  it("returns the atomic apply summary", async () => {
    mockApplyDraft.mockResolvedValueOnce({ ok: true, idempotent: false, result: { added: 1, changed: 2, deleted: 0, total: 3 } });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/import-draft/[draftId]/apply/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }), { params: Promise.resolve({ id: "class-1", draftId: "draft-1" }) });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.result).toEqual({ added: 1, changed: 2, deleted: 0, total: 3 });
  });
});
