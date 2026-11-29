import { z } from "zod";
import { requireSessionUser } from "@/lib/auth-guards";
import { createAppErrorResponse } from "@/lib/api-error";
import { getClassroomGradebookImportHistory } from "@/lib/api-handlers/classroom-gradebook-sheet/import-history";
import { requireGoogleSheetsGradebookRollout } from "@/lib/google-workspace/google-sheets-rollout";

const querySchema = z.object({
  studentId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  assignmentId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  changeKind: z.enum(["ADDED", "CHANGED", "DELETED"]).optional(),
  academicYear: z.string().trim().min(1).max(30).optional(),
  termId: z.string().trim().min(1).max(100).optional(),
  termUnspecified: z.enum(["true"]).transform(() => true).optional(),
  cursor: z.string().trim().min(1).max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const user = await requireSessionUser();
  if (!user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401);
  const url = new URL(request.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return createAppErrorResponse("INVALID_PAYLOAD", "Invalid import history query", 400);
  try {
    const result = await getClassroomGradebookImportHistory({ classroomId: id, userId: user.id, ...parsed.data });
    if (!result) return createAppErrorResponse("NOT_FOUND", "Classroom not found", 404);
    if (result.invalidCursor) return createAppErrorResponse("INVALID_PAYLOAD", "Invalid import history cursor", 400);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[CLASSROOM_GOOGLE_SHEETS_IMPORT_HISTORY]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Could not load import history", 500);
  }
}
