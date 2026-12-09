import { z } from "zod";
import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import { logAuditEvent } from "@/lib/security/audit-log";
import { createGoogleGradebookImportDraft } from "@/lib/services/classroom-gradebook/create-google-gradebook-import-draft";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

const draftSchema = z.object({
  diffRevision: z.string().regex(/^[a-f\d]{64}$/i),
  selected: z.array(z.object({
    studentId: z.string().trim().min(1).max(100),
    assignmentId: z.string().trim().min(1).max(100),
  })).min(1).max(5_000),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const parsed = draftSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return createAppErrorResponse("INVALID_PAYLOAD", "Invalid import draft", 400);

  try {
    const result = await createGoogleGradebookImportDraft({
      classroomId: id,
      userId: user.id,
      ...parsed.data,
    });
    if (!result.ok) {
      const status = result.code === "CLASSROOM_NOT_FOUND" ? 404
        : result.code === "IMPORT_DIFF_STALE" ? 409
          : result.code === "IMPORT_PREVIEW_TRUNCATED" ? 413
          : result.code === "GRADEBOOK_SHEET_SCHEMA_INVALID" || result.code === "GRADEBOOK_SHEET_IDENTITY_MISMATCH" ? 422
            : 400;
      return createAppErrorResponse("INVALID_PAYLOAD", result.code, status);
    }
    logAuditEvent({
      actorUserId: user.id,
      action: "classroom.google_sheets.import_draft_created",
      category: "classroom",
      targetType: "classroom",
      targetId: id,
      metadata: {
        draftId: result.draft.id,
        diffRevision: result.draft.diffRevision,
        changeCount: result.draft.changeCount,
        selectedChanges: result.draft.selectedChanges,
        idempotent: result.idempotent,
      },
    });
    return Response.json({
      draft: {
        id: result.draft.id,
        status: result.draft.status,
        diffRevision: result.draft.diffRevision,
        changeCount: result.draft.changeCount,
        expiresAt: result.draft.expiresAt,
      },
      idempotent: result.idempotent,
    });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_IMPORT_DRAFT]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Could not create import draft", 500);
  }
}
