import { beforeEach, describe, expect, it, vi } from "vitest";

const mockConnectionFindUnique = vi.fn();
const mockConnectionUpdate = vi.fn();
const mockDecryptToken = vi.fn();
const mockEncryptToken = vi.fn();
const mockRefreshToken = vi.fn();

vi.mock("@/lib/db", () => ({
  db: {
    googleWorkspaceConnection: {
      findUnique: mockConnectionFindUnique,
      update: mockConnectionUpdate,
    },
  },
}));
vi.mock("@/lib/google-workspace/google-sheets-oauth", () => ({
  decryptGoogleWorkspaceToken: mockDecryptToken,
  encryptGoogleWorkspaceToken: mockEncryptToken,
  refreshGoogleWorkspaceAccessToken: mockRefreshToken,
}));

const connection = {
  id: "connection-1",
  userId: "user-1",
  status: "ACTIVE",
  accessTokenCiphertext: "ciphertext",
  accessTokenIv: "iv",
  accessTokenTag: "tag",
  refreshTokenCiphertext: "refresh-ciphertext",
  refreshTokenIv: "refresh-iv",
  refreshTokenTag: "refresh-tag",
  accessTokenExpiresAt: new Date("2030-01-01T00:00:00Z"),
};

describe("Google Workspace API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnectionFindUnique.mockResolvedValue(connection);
    mockDecryptToken.mockReturnValue("access-token");
  });

  it("normalizes a spreadsheet id or URL and rejects arbitrary text", async () => {
    const { normalizeSpreadsheetId } = await import("@/lib/google-workspace/google-workspace-client");
    const id = "1abcdefghijklmnopqrstuvwxyzABCDE";
    expect(normalizeSpreadsheetId(id)).toBe(id);
    expect(normalizeSpreadsheetId(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(id);
    expect(normalizeSpreadsheetId("not-a-sheet")).toBeNull();
  });

  it("refreshes and persists an expired access token without exposing the refresh token", async () => {
    mockConnectionFindUnique.mockResolvedValueOnce({ ...connection, accessTokenExpiresAt: new Date("2020-01-01T00:00:00Z") });
    mockDecryptToken.mockReturnValueOnce("refresh-token");
    mockRefreshToken.mockResolvedValueOnce({ accessToken: "new-access-token", expiresAt: new Date("2030-01-01T00:00:00Z"), scopes: [] });
    mockEncryptToken.mockReturnValueOnce({ ciphertext: "new-ciphertext", iv: "new-iv", tag: "new-tag" });
    mockConnectionUpdate.mockResolvedValueOnce({ ...connection, accessTokenExpiresAt: new Date("2030-01-01T00:00:00Z") });
    const { getGoogleWorkspaceAccessToken } = await import("@/lib/google-workspace/google-workspace-client");

    const result = await getGoogleWorkspaceAccessToken("user-1", vi.fn(), new Date("2026-11-29T00:00:00Z"));
    expect(result.accessToken).toBe("new-access-token");
    expect(mockRefreshToken).toHaveBeenCalledWith("refresh-token", expect.any(Function));
    expect(mockConnectionUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ accessTokenCiphertext: "new-ciphertext", lastErrorCode: null }),
    }));
    expect(JSON.stringify(mockConnectionUpdate.mock.calls)).not.toContain("refresh-token");
  });

  it("creates a blank gradebook workbook without writing score values", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      spreadsheetId: "1abcdefghijklmnopqrstuvwxyzABCDE",
      spreadsheetUrl: "https://docs.google.com/spreadsheets/d/1abcdefghijklmnopqrstuvwxyzABCDE/edit",
      properties: { title: "ม.1/1 - สมุดคะแนน" },
      sheets: [{ properties: { sheetId: 0, title: "คะแนน", index: 0 } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const { createGoogleGradebookSpreadsheet } = await import("@/lib/google-workspace/google-workspace-client");
    const result = await createGoogleGradebookSpreadsheet("user-1", "ม.1/1 - สมุดคะแนน", fetcher);

    expect(result.spreadsheet.title).toBe("ม.1/1 - สมุดคะแนน");
    const requestBody = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(requestBody).toEqual({
      properties: { title: "ม.1/1 - สมุดคะแนน" },
      sheets: [{ properties: { title: "คะแนน" } }],
    });
    expect(JSON.stringify(requestBody)).not.toContain("student");
  });

  it("lists only spreadsheet files exposed by the drive.file grant", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      files: [{ id: "sheet-1", name: "Gradebook", webViewLink: "https://example.test/sheet-1", modifiedTime: "2026-11-29T00:00:00Z", capabilities: { canEdit: true } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const { listAccessibleGoogleSpreadsheets } = await import("@/lib/google-workspace/google-workspace-client");
    const files = await listAccessibleGoogleSpreadsheets("user-1", fetcher);

    expect(files).toEqual([{ id: "sheet-1", name: "Gradebook", url: "https://example.test/sheet-1", modifiedTime: "2026-11-29T00:00:00Z" }]);
    expect(String(fetcher.mock.calls[0][0])).toContain("application%2Fvnd.google-apps.spreadsheet");
  });

  it("rejects a pasted workbook when the teacher cannot edit it", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: "1abcdefghijklmnopqrstuvwxyzABCDE",
      name: "Read only",
      mimeType: "application/vnd.google-apps.spreadsheet",
      trashed: false,
      capabilities: { canEdit: false },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const { getGoogleSpreadsheetMetadata } = await import("@/lib/google-workspace/google-workspace-client");

    await expect(getGoogleSpreadsheetMetadata("user-1", "1abcdefghijklmnopqrstuvwxyzABCDE", fetcher))
      .rejects.toThrow("GOOGLE_SPREADSHEET_NOT_EDITABLE");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("writes standard tabs and verifies the remote source revision and job key", async () => {
    const spreadsheetId = "1abcdefghijklmnopqrstuvwxyzABCDE";
    const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ id: spreadsheetId, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false, capabilities: { canEdit: true } }))
      .mockResolvedValueOnce(jsonResponse({ spreadsheetId, properties: { title: "Gradebook" }, sheets: [{ properties: { sheetId: 0, title: "Sheet1", index: 0 } }] }))
      .mockResolvedValueOnce(jsonResponse({ values: [] }))
      .mockResolvedValueOnce(jsonResponse({ id: spreadsheetId, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false, capabilities: { canEdit: true } }))
      .mockResolvedValueOnce(jsonResponse({ spreadsheetId, properties: { title: "Gradebook" }, sheets: ["Sheet1", "คะแนน", "รายการงาน", "ข้อมูลระบบ"].map((title, index) => ({ properties: { sheetId: index, title, index } })) }))
      .mockResolvedValueOnce(jsonResponse({ replies: [{}] }))
      .mockResolvedValueOnce(jsonResponse({ totalUpdatedCells: 20 }))
      .mockResolvedValueOnce(jsonResponse({ values: [["SourceRevision", "revision-1"], ["JobKey", "job-1"]] }));
    const { writeGoogleGradebookSnapshot } = await import("@/lib/google-workspace/google-workspace-client");
    const result = await writeGoogleGradebookSnapshot("user-1", {
      spreadsheetId,
      sourceRevision: "revision-1",
      jobKey: "job-1",
      scores: [["StudentID", "Name"], ["student-1", "Alpha"]],
      assignments: [["AssignmentID", "Name"], ["assignment-1", "Work"]],
      metadata: [["SourceRevision", "revision-1"], ["JobKey", "job-1"]],
    }, fetcher);

    expect(result.verifiedSourceRevision).toBe("revision-1");
    expect(fetcher).toHaveBeenCalledTimes(8);
    const hideCall = fetcher.mock.calls.find((call) => String(call[1]?.body).includes("updateDimensionProperties"));
    expect(JSON.parse(String(hideCall?.[1]?.body)).requests[0].updateDimensionProperties).toEqual({
      range: { sheetId: 1, dimension: "COLUMNS", startIndex: 0, endIndex: 1 },
      properties: { hiddenByUser: true },
      fields: "hiddenByUser",
    });
    const writeCall = fetcher.mock.calls.find((call) => String(call[0]).endsWith("/values:batchUpdate"));
    const writeBody = JSON.parse(String(writeCall?.[1]?.body));
    expect(writeBody.data.map((entry: { range: string }) => entry.range)).toEqual([
      "'คะแนน'!A:ZZ",
      "'รายการงาน'!A:ZZ",
      "'ข้อมูลระบบ'!A:ZZ",
    ]);
  });

  it("does not overwrite a gradebook with local edits", async () => {
    const spreadsheetId = "1abcdefghijklmnopqrstuvwxyzABCDE";
    const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ id: spreadsheetId, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false, capabilities: { canEdit: true } }))
      .mockResolvedValueOnce(jsonResponse({ spreadsheetId, properties: { title: "Gradebook" }, sheets: ["คะแนน", "รายการงาน", "ข้อมูลระบบ"].map((title, index) => ({ properties: { sheetId: index, title, index } })) }))
      .mockResolvedValueOnce(jsonResponse({ valueRanges: [
        { values: [["StudentID"], ["student-1", 9]] },
        { values: [["AssignmentID"]] },
        { values: [["ClassroomID", "class-1"], ["SourceRevision", "old-revision"], ["JobKey", "old-job"]] },
      ] }));
    const { writeGoogleGradebookSnapshot } = await import("@/lib/google-workspace/google-workspace-client");
    await expect(writeGoogleGradebookSnapshot("user-1", {
      spreadsheetId,
      sourceRevision: "revision-1",
      jobKey: "job-1",
      scores: [["StudentID"]],
      assignments: [["AssignmentID"]],
      metadata: [["ClassroomID", "class-1"], ["SourceRevision", "revision-1"], ["JobKey", "job-1"]],
    }, fetcher)).rejects.toThrow("GRADEBOOK_SHEET_HAS_UNIMPORTED_CHANGES");
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("allows a new export when the sheet still matches the previous export", async () => {
    const spreadsheetId = "1abcdefghijklmnopqrstuvwxyzABCDE";
    const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ id: spreadsheetId, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false, capabilities: { canEdit: true } }))
      .mockResolvedValueOnce(jsonResponse({ spreadsheetId, properties: { title: "Gradebook" }, sheets: ["คะแนน", "รายการงาน", "ข้อมูลระบบ"].map((title, index) => ({ properties: { sheetId: index, title, index } })) }))
      .mockResolvedValueOnce(jsonResponse({ valueRanges: [
        { values: [["StudentID", "Name"], ["student-1", "Alpha"], ["student-2", "Beta"]] },
        { values: [["AssignmentID"]] },
        { values: [["ClassroomID", "class-1"], ["SourceRevision", "old-revision"], ["JobKey", "old-job"]] },
      ] }))
      .mockResolvedValueOnce(jsonResponse({ replies: [{}] }))
      .mockResolvedValueOnce(jsonResponse({ totalUpdatedCells: 20 }))
      .mockResolvedValueOnce(jsonResponse({ values: [["SourceRevision", "new-revision"], ["JobKey", "new-job"]] }));
    const { writeGoogleGradebookSnapshot } = await import("@/lib/google-workspace/google-workspace-client");
    const result = await writeGoogleGradebookSnapshot("user-1", {
      spreadsheetId,
      sourceRevision: "new-revision",
      jobKey: "new-job",
      previousExport: {
        sourceRevision: "old-revision",
        jobKey: "old-job",
        scores: [["StudentID", "Name"], ["student-1", "Alpha"], ["student-2", "Beta"]],
        assignments: [["AssignmentID"]],
      },
      scores: [["StudentID", "Name"], ["student-1", "Alpha"]],
      assignments: [["AssignmentID"]],
      metadata: [["ClassroomID", "class-1"], ["SourceRevision", "new-revision"], ["JobKey", "new-job"]],
    }, fetcher);
    expect(result.verifiedSourceRevision).toBe("new-revision");
    expect(fetcher).toHaveBeenCalledTimes(6);
    const writeCall = fetcher.mock.calls.find((call) => String(call[0]).endsWith("/values:batchUpdate"));
    expect(JSON.parse(String(writeCall?.[1]?.body)).data[0].values).toEqual([
      ["StudentID", "Name"],
      ["student-1", "Alpha"],
      ["", ""],
    ]);
  });

  it("blocks a new export when a teacher changed a score but the sheet metadata is unchanged", async () => {
    const spreadsheetId = "1abcdefghijklmnopqrstuvwxyzABCDE";
    const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ id: spreadsheetId, mimeType: "application/vnd.google-apps.spreadsheet", trashed: false, capabilities: { canEdit: true } }))
      .mockResolvedValueOnce(jsonResponse({ spreadsheetId, properties: { title: "Gradebook" }, sheets: ["คะแนน", "รายการงาน", "ข้อมูลระบบ"].map((title, index) => ({ properties: { sheetId: index, title, index } })) }))
      .mockResolvedValueOnce(jsonResponse({ valueRanges: [
        { values: [["StudentID", "Score"], ["student-1", 9]] },
        { values: [["AssignmentID"]] },
        { values: [["ClassroomID", "class-1"], ["SourceRevision", "old-revision"], ["JobKey", "old-job"]] },
      ] }));
    const { writeGoogleGradebookSnapshot } = await import("@/lib/google-workspace/google-workspace-client");
    await expect(writeGoogleGradebookSnapshot("user-1", {
      spreadsheetId,
      sourceRevision: "new-revision",
      jobKey: "new-job",
      previousExport: {
        sourceRevision: "old-revision",
        jobKey: "old-job",
        scores: [["StudentID", "Score"], ["student-1", 8]],
        assignments: [["AssignmentID"]],
      },
      scores: [["StudentID", "Score"], ["student-1", 10]],
      assignments: [["AssignmentID"]],
      metadata: [["ClassroomID", "class-1"], ["SourceRevision", "new-revision"], ["JobKey", "new-job"]],
    }, fetcher)).rejects.toThrow("GRADEBOOK_SHEET_HAS_UNIMPORTED_CHANGES");
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("reads only bounded standard gradebook ranges with unformatted values", async () => {
    const spreadsheetId = "1abcdefghijklmnopqrstuvwxyzABCDE";
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      valueRanges: [
        { range: "คะแนน!A1:ZZ5001", values: [["StudentID"], ["student-1"]] },
        { range: "รายการงาน!A1:E501", values: [["AssignmentID"], ["assignment-1"]] },
        { range: "ข้อมูลระบบ!A1:B30", values: [["SchemaVersion", 1]] },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const { readGoogleGradebookSnapshot } = await import("@/lib/google-workspace/google-workspace-client");
    const result = await readGoogleGradebookSnapshot("user-1", spreadsheetId, fetcher);

    expect(result.scores[1]).toEqual(["student-1"]);
    const url = String(fetcher.mock.calls[0][0]);
    expect(url).toContain("values:batchGet");
    expect(url).toContain("valueRenderOption=UNFORMATTED_VALUE");
    expect(url).toContain("ZZ5001");
    expect(url).toContain("E501");
  });
});
