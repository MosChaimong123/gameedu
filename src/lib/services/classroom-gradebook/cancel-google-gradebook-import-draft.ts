import { db } from "@/lib/db";

export async function cancelGoogleGradebookImportDraft(input: {
  classroomId: string;
  userId: string;
  draftId: string;
}) {
  const classroom = await db.classroom.findFirst({
    where: { id: input.classroomId, teacherId: input.userId },
    select: { gradebookSheet: { select: { id: true } } },
  });
  if (!classroom) return { ok: false as const, code: "CLASSROOM_NOT_FOUND" };
  if (!classroom.gradebookSheet) return { ok: false as const, code: "GRADEBOOK_WORKBOOK_NOT_LINKED" };
  const draft = await db.gradebookSheetImportDraft.findFirst({
    where: {
      id: input.draftId,
      workbookId: classroom.gradebookSheet.id,
      requestedById: input.userId,
    },
    select: { id: true, status: true },
  });
  if (!draft) return { ok: false as const, code: "IMPORT_DRAFT_NOT_FOUND" };
  if (draft.status === "CANCELLED") return { ok: true as const, idempotent: true };
  if (draft.status !== "DRAFT") return { ok: false as const, code: "IMPORT_DRAFT_NOT_CANCELLABLE" };
  const cancelled = await db.gradebookSheetImportDraft.updateMany({
    where: { id: draft.id, status: "DRAFT" },
    data: { status: "CANCELLED" },
  });
  if (cancelled.count !== 1) return { ok: false as const, code: "IMPORT_DRAFT_CONFLICT" };
  return { ok: true as const, idempotent: false };
}
