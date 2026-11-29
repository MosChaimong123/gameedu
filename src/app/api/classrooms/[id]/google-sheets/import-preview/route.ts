import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import { previewGoogleGradebookImport } from "@/lib/services/classroom-gradebook/preview-google-gradebook-import";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  try {
    const result = await previewGoogleGradebookImport({ classroomId: id, userId: user.id });
    if (!result.ok) {
      const status = result.code === "CLASSROOM_NOT_FOUND" ? 404
        : result.code === "GOOGLE_WORKSPACE_NOT_CONNECTED" || result.code === "GRADEBOOK_WORKBOOK_NOT_LINKED" ? 409
          : result.code === "GRADEBOOK_SHEET_SCHEMA_INVALID" || result.code === "GRADEBOOK_SHEET_IDENTITY_MISMATCH" ? 422
            : 400;
      return createAppErrorResponse("INVALID_PAYLOAD", result.code, status);
    }
    return Response.json(result.preview, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_IMPORT_PREVIEW]", error);
    const reason = error instanceof Error ? error.message.split(":")[0] : "GOOGLE_SHEET_READ_FAILED";
    return createAppErrorResponse("INTERNAL_ERROR", reason, 500);
  }
}
