import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { previewGoogleGradebookImport } from "@/lib/services/classroom-gradebook/preview-google-gradebook-import";

const IMPORT_DRAFT_TTL_MS = 30 * 60_000;

type SelectedChangeKey = { studentId: string; assignmentId: string };

function changeKey(change: SelectedChangeKey) {
  return `${change.studentId}:${change.assignmentId}`;
}

export async function createGoogleGradebookImportDraft(input: {
  classroomId: string;
  userId: string;
  diffRevision: string;
  selected: SelectedChangeKey[];
}) {
  const uniqueKeys = [...new Set(input.selected.map(changeKey))].sort();
  if (uniqueKeys.length === 0 || uniqueKeys.length !== input.selected.length || uniqueKeys.length > 5_000) {
    return { ok: false as const, code: "IMPORT_SELECTION_INVALID" };
  }

  const current = await previewGoogleGradebookImport({
    classroomId: input.classroomId,
    userId: input.userId,
  });
  if (!current.ok) return current;
  if (current.preview.truncated) return { ok: false as const, code: "IMPORT_PREVIEW_TRUNCATED" };
  if (current.preview.diffRevision !== input.diffRevision) {
    return { ok: false as const, code: "IMPORT_DIFF_STALE", preview: current.preview };
  }

  const byKey = new Map(current.preview.changes.map((change) => [changeKey(change), change]));
  const selectedChanges = uniqueKeys.map((key) => byKey.get(key));
  if (selectedChanges.some((change) => !change)) {
    return { ok: false as const, code: "IMPORT_SELECTION_INVALID" };
  }
  const verifiedChanges = selectedChanges.filter((change): change is NonNullable<typeof change> => Boolean(change));
  const draftKey = createHash("sha256")
    .update(`gradebook-import-draft:v1:${current.workbookId}:${input.diffRevision}:${uniqueKeys.join("|")}`)
    .digest("hex");
  const existing = await db.gradebookSheetImportDraft.findUnique({ where: { draftKey } });
  if (existing) return { ok: true as const, draft: existing, idempotent: true };

  const expiresAt = new Date(Date.now() + IMPORT_DRAFT_TTL_MS);
  try {
    const draft = await db.gradebookSheetImportDraft.create({
      data: {
        workbookId: current.workbookId,
        draftKey,
        requestedById: input.userId,
        diffRevision: current.preview.diffRevision,
        sourceRevision: current.preview.currentSourceRevision,
        remoteSourceRevision: current.preview.remoteSourceRevision,
        academicYear: current.preview.academicYear,
        termId: current.preview.term?.id ?? null,
        termName: current.preview.term?.name ?? null,
        selectedChanges: JSON.parse(JSON.stringify(verifiedChanges)),
        changeCount: verifiedChanges.length,
        status: "DRAFT",
        expiresAt,
      },
    });
    return { ok: true as const, draft, idempotent: false };
  } catch {
    const draft = await db.gradebookSheetImportDraft.findUnique({ where: { draftKey } });
    if (!draft) throw new Error("IMPORT_DRAFT_CREATE_FAILED");
    return { ok: true as const, draft, idempotent: true };
  }
}
