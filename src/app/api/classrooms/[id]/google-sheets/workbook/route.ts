import { z } from "zod";
import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import {
  createAndLinkClassroomGradebook,
  getClassroomGradebookWorkspace,
  linkExistingClassroomGradebook,
  unlinkClassroomGradebook,
} from "@/lib/api-handlers/classroom-gradebook-sheet/handler";
import { logAuditEvent } from "@/lib/security/audit-log";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

const workbookActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), title: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal("select"), spreadsheetId: z.string().trim().min(20).max(500) }),
]);

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  try {
    const url = new URL(request.url);
    const workspace = await getClassroomGradebookWorkspace({
      classroomId: id,
      userId: user.id,
      includeAvailableFiles: url.searchParams.get("includeFiles") !== "false",
    });
    if (!workspace) return createAppErrorResponse("NOT_FOUND", "Classroom not found", 404);
    return Response.json(workspace, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CLASSROOM_GRADEBOOK_WORKSPACE_GET]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Could not load Google Sheets workspace", 500);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const parsed = workbookActionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return createAppErrorResponse("INVALID_PAYLOAD", "Invalid workbook action", 400);
  try {
    const workbook = parsed.data.action === "create"
      ? await createAndLinkClassroomGradebook({ classroomId: id, userId: user.id, title: parsed.data.title })
      : await linkExistingClassroomGradebook({ classroomId: id, userId: user.id, spreadsheetId: parsed.data.spreadsheetId });
    if (!workbook) return createAppErrorResponse("NOT_FOUND", "Classroom not found", 404);
    logAuditEvent({
      actorUserId: user.id,
      action: parsed.data.action === "create"
        ? "classroom.google_sheets.workbook_created"
        : "classroom.google_sheets.workbook_linked",
      category: "classroom",
      targetType: "classroom",
      targetId: id,
      metadata: { spreadsheetId: workbook.spreadsheetId },
    });
    return Response.json({
      workbook: {
        spreadsheetId: workbook.spreadsheetId,
        title: workbook.spreadsheetTitle,
        url: workbook.spreadsheetUrl,
        status: workbook.status,
      },
    });
  } catch (error) {
    console.error("[CLASSROOM_GRADEBOOK_WORKSPACE_POST]", error);
    const reason = error instanceof Error ? error.message.split(":")[0] : "GOOGLE_WORKBOOK_FAILED";
    return createAppErrorResponse("INVALID_PAYLOAD", reason, 400);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const result = await unlinkClassroomGradebook(id, user.id);
  if (!result) return createAppErrorResponse("NOT_FOUND", "Classroom not found", 404);
  logAuditEvent({
    actorUserId: user.id,
    action: "classroom.google_sheets.workbook_unlinked",
    category: "classroom",
    targetType: "classroom",
    targetId: id,
  });
  return Response.json({ ok: true, ...result });
}
