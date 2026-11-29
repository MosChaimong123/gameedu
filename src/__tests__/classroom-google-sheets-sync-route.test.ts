import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockConfirmSync = vi.fn();
const mockGetSyncHistory = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/services/classroom-gradebook/sync-google-gradebook", () => ({
  confirmGoogleGradebookSync: mockConfirmSync,
}));
vi.mock("@/lib/api-handlers/classroom-gradebook-sheet/handler", () => ({
  getClassroomGradebookSyncHistory: mockGetSyncHistory,
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

const classroomId = "64b64c88e4b0f5a2a7f21c12";
const sourceRevision = "a".repeat(64);

describe("classroom Google Sheets confirmed sync route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
  });

  it("requires authentication before accepting a revision", async () => {
    mockRequireSessionUser.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/sync/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ sourceRevision }) }), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(401);
    expect(mockConfirmSync).not.toHaveBeenCalled();
  });

  it("returns only the classroom sync history supplied by the ownership-scoped handler", async () => {
    mockGetSyncHistory.mockResolvedValueOnce([{
      id: "job-1",
      status: "FAILED",
      sourceRevision,
      targetRevision: 0,
      attempts: 1,
      lastErrorCode: "GOOGLE_API_FAILED",
      createdAt: new Date("2026-11-29T00:00:00Z"),
    }]);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/sync/route");
    const response = await route.GET(new Request("http://localhost?limit=10"), { params: Promise.resolve({ id: classroomId }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockGetSyncHistory).toHaveBeenCalledWith({ classroomId, userId: "teacher-1", limit: 10 });
    expect(body.jobs).toEqual([expect.objectContaining({ id: "job-1", status: "FAILED" })]);
  });

  it("does not expose sync history for a classroom the teacher does not own", async () => {
    mockGetSyncHistory.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/sync/route");
    const response = await route.GET(new Request("http://localhost"), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(404);
  });

  it("returns conflict when scores changed after preview", async () => {
    mockConfirmSync.mockResolvedValueOnce({ ok: false, code: "GRADEBOOK_PREVIEW_STALE" });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/sync/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceRevision }) }), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(409);
  });

  it("returns the verified target revision on success", async () => {
    mockConfirmSync.mockResolvedValueOnce({
      ok: true,
      idempotent: false,
      job: { id: "job-1", status: "SUCCEEDED", sourceRevision, targetRevision: 3, completedAt: new Date("2026-11-29T00:00:00Z") },
    });
    const route = await import("@/app/api/classrooms/[id]/google-sheets/sync/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceRevision }) }), { params: Promise.resolve({ id: classroomId }) });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.job).toEqual(expect.objectContaining({ status: "SUCCEEDED", targetRevision: 3 }));
  });
});
