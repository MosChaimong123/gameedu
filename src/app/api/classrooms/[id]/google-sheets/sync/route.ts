import { z } from "zod";
import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import { confirmGoogleGradebookSync } from "@/lib/services/classroom-gradebook/sync-google-gradebook";
import { logAuditEvent } from "@/lib/security/audit-log";
import { getClassroomGradebookSyncHistory } from "@/lib/api-handlers/classroom-gradebook-sheet/handler";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

const confirmSchema = z.object({ sourceRevision: z.string().regex(/^[a-f\d]{64}$/i) });

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const requestedLimit = Number(new URL(request.url).searchParams.get("limit") ?? "10");
  const limit = Number.isInteger(requestedLimit) ? requestedLimit : 10;
  try {
    const jobs = await getClassroomGradebookSyncHistory({
      classroomId: id,
      userId: user.id,
      limit,
    });
    if (!jobs) return createAppErrorResponse("NOT_FOUND", "Classroom not found", 404);
    return Response.json({ jobs }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_SYNC_HISTORY]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Could not load sync history", 500);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return createAppErrorResponse("INVALID_PAYLOAD", "Invalid source revision", 400);

  try {
    const result = await confirmGoogleGradebookSync({
      classroomId: id,
      userId: user.id,
      sourceRevision: parsed.data.sourceRevision,
    });
    if (!result.ok) {
      const status = result.code === "CLASSROOM_NOT_FOUND" ? 404
        : result.code === "GRADEBOOK_PREVIEW_STALE" ? 409
          : result.code === "GRADEBOOK_SYNC_IN_PROGRESS" ? 409
          : result.code === "GRADEBOOK_SYNC_NOT_READY" ? 422
            : result.code === "GRADEBOOK_SYNC_FAILED" ? 500
              : 400;
      logAuditEvent({
        actorUserId: user.id,
        action: "classroom.google_sheets.sync_failed",
        category: "classroom",
        status: "error",
        reason: result.code,
        targetType: "classroom",
        targetId: id,
      });
      return createAppErrorResponse("INVALID_PAYLOAD", result.code, status);
    }
    logAuditEvent({
      actorUserId: user.id,
      action: "classroom.google_sheets.sync_succeeded",
      category: "classroom",
      targetType: "classroom",
      targetId: id,
      metadata: {
        jobId: result.job.id,
        sourceRevision: result.job.sourceRevision,
        targetRevision: result.job.targetRevision,
        idempotent: result.idempotent,
      },
    });
    return Response.json({
      ok: true,
      idempotent: result.idempotent,
      job: {
        id: result.job.id,
        status: result.job.status,
        sourceRevision: result.job.sourceRevision,
        targetRevision: result.job.targetRevision,
        completedAt: result.job.completedAt,
      },
    });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_SYNC]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Google Sheets sync failed", 500);
  }
}
