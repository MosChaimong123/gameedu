import { db } from "@/lib/db";
import { dbAssignmentTypeToFormType } from "@/lib/assignment-type";
import { parseAndValidateManualScore } from "@/lib/validate-manual-assignment-score";
import { previewGoogleGradebookImport } from "@/lib/services/classroom-gradebook/preview-google-gradebook-import";

type VerifiedChange = {
  kind: "ADDED" | "CHANGED" | "DELETED";
  studentId: string;
  studentName: string;
  assignmentId: string;
  assignmentName: string;
  previousScore: number | null;
  sheetScore: number | null;
  maxScore: number;
  importMode: "SCORE";
};

class ImportApplyConflict extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

function changeKey(change: Pick<VerifiedChange, "studentId" | "assignmentId">) {
  return `${change.studentId}:${change.assignmentId}`;
}

function sameScore(left: number | null, right: number | null) {
  if (left === null || right === null) return left === right;
  return Math.abs(left - right) < 1e-9;
}

function parseVerifiedChanges(value: unknown): VerifiedChange[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 500) return null;
  const changes: VerifiedChange[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const change = entry as Record<string, unknown>;
    if (
      (change.kind !== "ADDED" && change.kind !== "CHANGED" && change.kind !== "DELETED") ||
      typeof change.studentId !== "string" ||
      typeof change.studentName !== "string" ||
      typeof change.assignmentId !== "string" ||
      typeof change.assignmentName !== "string" ||
      (change.previousScore !== null && typeof change.previousScore !== "number") ||
      (change.sheetScore !== null && typeof change.sheetScore !== "number") ||
      typeof change.maxScore !== "number" ||
      change.importMode !== "SCORE"
    ) return null;
    changes.push(change as VerifiedChange);
  }
  return changes;
}

function hasProtectedSubmissionData(submission: {
  content: string | null;
  cheatingLogs: unknown;
  attemptStartedAt: Date | null;
  quizCompletedAt: Date | null;
}) {
  const logs = submission.cheatingLogs;
  return Boolean(
    submission.content ||
    submission.attemptStartedAt ||
    submission.quizCompletedAt ||
    (Array.isArray(logs) ? logs.length > 0 : logs && typeof logs === "object")
  );
}

export async function applyGoogleGradebookImportDraft(input: {
  classroomId: string;
  userId: string;
  draftId: string;
  diffRevision: string;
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
  });
  if (!draft) return { ok: false as const, code: "IMPORT_DRAFT_NOT_FOUND" };
  if (draft.status === "APPLIED") {
    return { ok: true as const, draft, idempotent: true, result: draft.applyResult };
  }
  if (draft.status !== "DRAFT") return { ok: false as const, code: "IMPORT_DRAFT_NOT_ACTIVE" };
  if (draft.expiresAt.getTime() <= Date.now()) {
    await db.gradebookSheetImportDraft.updateMany({
      where: { id: draft.id, status: "DRAFT" },
      data: { status: "STALE" },
    });
    return { ok: false as const, code: "IMPORT_DRAFT_EXPIRED" };
  }
  if (draft.diffRevision !== input.diffRevision) {
    return { ok: false as const, code: "IMPORT_DIFF_STALE" };
  }
  const storedChanges = parseVerifiedChanges(draft.selectedChanges);
  if (!storedChanges || storedChanges.length !== draft.changeCount) {
    return { ok: false as const, code: "IMPORT_DRAFT_INVALID" };
  }

  const current = await previewGoogleGradebookImport({
    classroomId: input.classroomId,
    userId: input.userId,
  });
  if (!current.ok) return current;
  if (
    current.workbookId !== draft.workbookId ||
    current.preview.diffRevision !== draft.diffRevision ||
    current.preview.currentSourceRevision !== draft.sourceRevision
  ) {
    await db.gradebookSheetImportDraft.updateMany({
      where: { id: draft.id, status: "DRAFT" },
      data: { status: "STALE" },
    });
    return { ok: false as const, code: "IMPORT_DIFF_STALE" };
  }
  const currentByKey = new Map(current.preview.changes.map((change) => [changeKey(change), change]));
  for (const stored of storedChanges) {
    const fresh = currentByKey.get(changeKey(stored));
    if (
      !fresh ||
      fresh.kind !== stored.kind ||
      !sameScore(fresh.previousScore, stored.previousScore) ||
      !sameScore(fresh.sheetScore, stored.sheetScore) ||
      fresh.importMode !== "SCORE"
    ) {
      await db.gradebookSheetImportDraft.updateMany({
        where: { id: draft.id, status: "DRAFT" },
        data: { status: "STALE" },
      });
      return { ok: false as const, code: "IMPORT_DIFF_STALE" };
    }
  }

  const appliedAt = new Date();
  try {
    const result = await db.$transaction(async (tx) => {
      const claimed = await tx.gradebookSheetImportDraft.updateMany({
        where: {
          id: draft.id,
          status: "DRAFT",
          diffRevision: draft.diffRevision,
          expiresAt: { gt: appliedAt },
        },
        data: { status: "APPLYING" },
      });
      if (claimed.count !== 1) throw new ImportApplyConflict("IMPORT_DRAFT_CONFLICT");

      const assignmentIds = [...new Set(storedChanges.map((change) => change.assignmentId))];
      const studentIds = [...new Set(storedChanges.map((change) => change.studentId))];
      const assignments = await tx.assignment.findMany({
        where: { id: { in: assignmentIds }, classId: input.classroomId },
        select: { id: true, type: true, maxScore: true, checklists: true },
      });
      const students = await tx.student.findMany({
        where: { id: { in: studentIds }, classId: input.classroomId },
        select: { id: true },
      });
      if (assignments.length !== assignmentIds.length || students.length !== studentIds.length) {
        throw new ImportApplyConflict("IMPORT_TARGET_MISSING");
      }
      const assignmentById = new Map(assignments.map((assignment) => [assignment.id, assignment]));
      const submissions = await tx.assignmentSubmission.findMany({
        where: { OR: storedChanges.map((change) => ({ studentId: change.studentId, assignmentId: change.assignmentId })) },
        select: {
          id: true,
          studentId: true,
          assignmentId: true,
          score: true,
          content: true,
          cheatingLogs: true,
          attemptStartedAt: true,
          quizCompletedAt: true,
        },
      });
      const submissionByKey = new Map(submissions.map((submission) => [changeKey(submission), submission]));

      for (const change of storedChanges) {
        const assignment = assignmentById.get(change.assignmentId);
        if (!assignment || dbAssignmentTypeToFormType(assignment.type) !== "score") {
          throw new ImportApplyConflict("IMPORT_ASSIGNMENT_UNSUPPORTED");
        }
        if (change.sheetScore !== null) {
          const validated = parseAndValidateManualScore(
            assignment.type,
            assignment.maxScore,
            assignment.checklists,
            change.sheetScore
          );
          if (!validated.ok || !sameScore(validated.score, change.sheetScore)) {
            throw new ImportApplyConflict("IMPORT_SCORE_INVALID");
          }
        }
        const existing = submissionByKey.get(changeKey(change));
        const existingScore = existing?.score ?? null;
        if (!sameScore(existingScore, change.previousScore)) {
          throw new ImportApplyConflict("IMPORT_SCORE_CHANGED");
        }
        if (change.kind === "ADDED" && existing) throw new ImportApplyConflict("IMPORT_SCORE_CHANGED");
        if ((change.kind === "CHANGED" || change.kind === "DELETED") && !existing) {
          throw new ImportApplyConflict("IMPORT_SCORE_CHANGED");
        }
        if (change.kind === "DELETED" && existing && hasProtectedSubmissionData(existing)) {
          throw new ImportApplyConflict("IMPORT_DELETE_HAS_SUBMISSION_CONTENT");
        }
      }

      for (const change of storedChanges) {
        const existing = submissionByKey.get(changeKey(change));
        if (change.kind === "ADDED") {
          await tx.assignmentSubmission.create({
            data: {
              studentId: change.studentId,
              assignmentId: change.assignmentId,
              score: change.sheetScore!,
              cheatingLogs: [],
            },
          });
        } else if (change.kind === "CHANGED") {
          const updated = await tx.assignmentSubmission.updateMany({
            where: { id: existing!.id, score: change.previousScore! },
            data: { score: change.sheetScore! },
          });
          if (updated.count !== 1) throw new ImportApplyConflict("IMPORT_SCORE_CHANGED");
        } else {
          const deleted = await tx.assignmentSubmission.deleteMany({
            where: { id: existing!.id, score: change.previousScore! },
          });
          if (deleted.count !== 1) throw new ImportApplyConflict("IMPORT_SCORE_CHANGED");
        }
      }

      await tx.gradebookScoreChange.createMany({
        data: storedChanges.map((change) => ({
          idempotencyKey: `${draft.id}:${change.studentId}:${change.assignmentId}`,
          draftId: draft.id,
          classroomId: input.classroomId,
          workbookId: draft.workbookId,
          actorUserId: input.userId,
          studentId: change.studentId,
          assignmentId: change.assignmentId,
          changeKind: change.kind,
          previousScore: change.previousScore,
          newScore: change.sheetScore,
          academicYear: draft.academicYear,
          termId: draft.termId,
          termName: draft.termName,
          appliedAt,
          metadata: {
            diffRevision: draft.diffRevision,
            sourceRevision: draft.sourceRevision,
            studentName: change.studentName,
            assignmentName: change.assignmentName,
          },
        })),
      });
      const counts = {
        added: storedChanges.filter((change) => change.kind === "ADDED").length,
        changed: storedChanges.filter((change) => change.kind === "CHANGED").length,
        deleted: storedChanges.filter((change) => change.kind === "DELETED").length,
        total: storedChanges.length,
      };
      await tx.gradebookSheetImportDraft.update({
        where: { id: draft.id },
        data: { status: "APPLIED", appliedAt, applyResult: counts },
      });
      return counts;
    });
    return { ok: true as const, draft: { ...draft, status: "APPLIED", appliedAt }, result, idempotent: false };
  } catch (error) {
    if (error instanceof ImportApplyConflict) {
      await db.gradebookSheetImportDraft.updateMany({
        where: { id: draft.id, status: "DRAFT" },
        data: { status: "STALE" },
      });
      return { ok: false as const, code: error.code };
    }
    throw error;
  }
}
