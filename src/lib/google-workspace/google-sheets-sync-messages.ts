export async function getGoogleSheetsSyncFailure(
  response: Response,
  t: (key: string) => string
) {
  const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  const reason = body?.error?.message;
  const keys: Record<string, string> = {
    GRADEBOOK_PREVIEW_STALE: "googleSheetsSyncStale",
    GRADEBOOK_SYNC_IN_PROGRESS: "googleSheetsSyncInProgress",
    GRADEBOOK_SHEET_HAS_UNIMPORTED_CHANGES: "googleSheetsSyncLocalEdits",
    GRADEBOOK_SHEET_IDENTITY_MISMATCH: "googleSheetsSyncWrongClassroom",
    GOOGLE_WORKSPACE_NOT_CONNECTED: "googleSheetsSyncReconnect",
    GOOGLE_REFRESH_TOKEN_MISSING: "googleSheetsSyncReconnect",
    GOOGLE_API_REQUEST_FAILED: "googleSheetsSyncGoogleError",
    GOOGLE_SPREADSHEET_NOT_EDITABLE: "googleSheetsSyncGoogleError",
  };
  return {
    stale: reason === "GRADEBOOK_PREVIEW_STALE",
    message: t(reason && keys[reason] ? keys[reason] : "googleSheetsSyncFailed"),
  };
}
