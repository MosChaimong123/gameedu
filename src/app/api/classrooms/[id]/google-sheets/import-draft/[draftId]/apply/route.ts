import { z } from "zod";
import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import { logAuditEvent } from "@/lib/security/audit-log";
import { applyGoogleGradebookImportDraft } from "@/lib/services/classroom-gradebook/apply-google-gradebook-import-draft";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

const applySchema = z.object({
  confirm: z.literal(true),
  diffRevision: z.string().regex(/^[a-f\d]{64}$/i),
});

export async function POST(request: Request, context: { params: Promise<{ id: string; draftId: string }> }) {
  const { id, draftId } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const parsed = applySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return createAppErrorResponse("INVALID_PAYLOAD", "Explicit import confirmation is required", 400);

  try {
    const result = await applyGoogleGradebookImportDraft({
      classroomId: id,
      userId: user.id,
      draftId,
      diffRevision: parsed.data.diffRevision,
    });
    if (!result.ok) {
      const status = result.code === "CLASSROOM_NOT_FOUND" || result.code === "IMPORT_DRAFT_NOT_FOUND" ? 404
        : result.code === "IMPORT_DRAFT_EXPIRED" || result.code === "IMPORT_DIFF_STALE" || result.code === "IMPORT_DRAFT_CONFLICT" || result.code === "IMPORT_SCORE_CHANGED" ? 409
          : result.code === "IMPORT_DRAFT_INVALID" || result.code === "IMPORT_ASSIGNMENT_UNSUPPORTED" || result.code === "IMPORT_DELETE_HAS_SUBMISSION_CONTENT" || result.code === "IMPORT_SCORE_INVALID" ? 422
            : 400;
      return createAppErrorResponse("INVALID_PAYLOAD", result.code, status);
    }
    logAuditEvent({
      actorUserId: user.id,
      action: "classroom.google_sheets.import_draft_applied",
      category: "classroom",
      targetType: "classroom",
      targetId: id,
      metadata: { draftId, result: result.result, idempotent: result.idempotent },
    });
    return Response.json({ ok: true, draftId, result: result.result, idempotent: result.idempotent });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_IMPORT_APPLY]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Could not apply import draft", 500);
  }
}
