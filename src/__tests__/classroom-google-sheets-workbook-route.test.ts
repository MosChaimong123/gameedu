import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockGetWorkspace = vi.fn();
const mockCreateWorkbook = vi.fn();
const mockLinkWorkbook = vi.fn();
const mockUnlinkWorkbook = vi.fn();

vi.mock("@/lib/auth-guards", () => ({ requireSessionUser: mockRequireSessionUser }));
vi.mock("@/lib/api-handlers/classroom-gradebook-sheet/handler", () => ({
  getClassroomGradebookWorkspace: mockGetWorkspace,
  createAndLinkClassroomGradebook: mockCreateWorkbook,
  linkExistingClassroomGradebook: mockLinkWorkbook,
  unlinkClassroomGradebook: mockUnlinkWorkbook,
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

const classroomId = "64b64c88e4b0f5a2a7f21c12";

describe("classroom Google Sheets workbook route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED = "true";
    process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS = "*";
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1", role: "TEACHER" });
    mockGetWorkspace.mockResolvedValue({ connected: true, workbook: null, availableSpreadsheets: [], preview: { ready: false } });
    mockCreateWorkbook.mockResolvedValue({
      spreadsheetId: "spreadsheet-123456789012345",
      spreadsheetTitle: "Gradebook",
      spreadsheetUrl: "https://docs.google.com/spreadsheets/d/spreadsheet-123456789012345/edit",
      status: "LINKED",
    });
  });

  it("requires authentication", async () => {
    mockRequireSessionUser.mockResolvedValueOnce(null);
    const route = await import("@/app/api/classrooms/[id]/google-sheets/workbook/route");
    const response = await route.GET(new Request("http://localhost"), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(401);
    expect(mockGetWorkspace).not.toHaveBeenCalled();
  });

  it("loads the workspace through the classroom-owned handler", async () => {
    const route = await import("@/app/api/classrooms/[id]/google-sheets/workbook/route");
    const response = await route.GET(new Request("http://localhost?includeFiles=true"), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(200);
    expect(mockGetWorkspace).toHaveBeenCalledWith({ classroomId, userId: "teacher-1", includeAvailableFiles: true });
  });

  it("creates a workbook only after validating the action payload", async () => {
    const route = await import("@/app/api/classrooms/[id]/google-sheets/workbook/route");
    const response = await route.POST(new Request("http://localhost", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", title: "ม.1/1 - สมุดคะแนน" }),
    }), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(200);
    expect(mockCreateWorkbook).toHaveBeenCalledWith({ classroomId, userId: "teacher-1", title: "ม.1/1 - สมุดคะแนน" });
  });

  it("rejects an invalid or undersized spreadsheet id before calling Google", async () => {
    const route = await import("@/app/api/classrooms/[id]/google-sheets/workbook/route");
    const response = await route.POST(new Request("http://localhost", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "select", spreadsheetId: "bad" }),
    }), { params: Promise.resolve({ id: classroomId }) });
    expect(response.status).toBe(400);
    expect(mockLinkWorkbook).not.toHaveBeenCalled();
  });
});
