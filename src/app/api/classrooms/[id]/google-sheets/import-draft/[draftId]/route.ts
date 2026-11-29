import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import { logAuditEvent } from "@/lib/security/audit-log";
import { cancelGoogleGradebookImportDraft } from "@/lib/services/classroom-gradebook/cancel-google-gradebook-import-draft";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string; draftId: string }> }) {
  const { id, draftId } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  try {
    const result = await cancelGoogleGradebookImportDraft({ classroomId: id, userId: user.id, draftId });
    if (!result.ok) {
      const status = result.code === "CLASSROOM_NOT_FOUND" || result.code === "IMPORT_DRAFT_NOT_FOUND" ? 404
        : result.code === "IMPORT_DRAFT_CONFLICT" ? 409
          : 400;
      return createAppErrorResponse("INVALID_PAYLOAD", result.code, status);
    }
    logAuditEvent({
      actorUserId: user.id,
      action: "classroom.google_sheets.import_draft_cancelled",
      category: "classroom",
      targetType: "classroom",
      targetId: id,
      metadata: { draftId, idempotent: result.idempotent },
    });
    return Response.json({ ok: true, idempotent: result.idempotent });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_IMPORT_DRAFT_CANCEL]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Could not cancel import draft", 500);
  }
}
