import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockExpireDrafts = vi.fn();

vi.mock("@/lib/services/classroom-gradebook/expire-google-gradebook-import-drafts", () => ({
  expireGoogleGradebookImportDrafts: mockExpireDrafts,
}));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent: vi.fn() }));

const previousSecret = process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET;

describe("Google Sheets import draft maintenance route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET = "maintenance-secret";
  });
  afterEach(() => {
    if (previousSecret === undefined) delete process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET;
    else process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET = previousSecret;
  });

  it("rejects requests without the dedicated secret", async () => {
    const route = await import("@/app/api/jobs/google-sheets-import-drafts/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST" }));
    expect(response.status).toBe(403);
    expect(mockExpireDrafts).not.toHaveBeenCalled();
  });

  it("runs the bounded maintenance service with a valid secret", async () => {
    mockExpireDrafts.mockResolvedValueOnce({ scanned: 3, updated: 3, hasMore: false, asOf: new Date("2026-11-29T12:00:00Z") });
    const route = await import("@/app/api/jobs/google-sheets-import-drafts/route");
    const response = await route.POST(new Request("http://localhost", { method: "POST", headers: { "x-cron-secret": "maintenance-secret" } }));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toEqual(expect.objectContaining({ ok: true, scanned: 3, updated: 3, hasMore: false }));
  });
});
