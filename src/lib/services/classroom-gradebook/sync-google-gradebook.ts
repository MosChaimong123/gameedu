import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { getClassroomGradebookWorkspace } from "@/lib/api-handlers/classroom-gradebook-sheet/handler";
import { writeGoogleGradebookSnapshot } from "@/lib/google-workspace/google-workspace-client";

const SYNC_LOCK_MS = 2 * 60_000;

type GradebookPreview = NonNullable<Awaited<ReturnType<typeof getClassroomGradebookWorkspace>>>["preview"];

function idempotencyKey(workbookId: string, spreadsheetId: string, sourceRevision: string) {
  return createHash("sha256")
    .update(`gradebook-sync:v1:${workbookId}:${spreadsheetId}:${sourceRevision}`)
    .digest("hex");
}

function snapshotMatrices(
  preview: GradebookPreview,
  input: { sourceRevision: string; targetRevision: number; jobKey: string; syncedAt: string }
) {
  if (preview.columns.length > 500 || preview.rows.length > 5_000) {
    throw new Error("GRADEBOOK_SNAPSHOT_TOO_LARGE");
  }
  const scoreHeader: (string | number | null)[] = [
    "StudentID",
    "Number",
    "Name",
    "Nickname",
    ...preview.columns.map((column) => column.name),
    "WeightedPercent",
    "Grade",
    "MissingCount",
  ];
  const scores: (string | number | null)[][] = [
    scoreHeader,
    ...preview.rows.map((row) => {
      const byAssignment = new Map(row.scores.map((score) => [score.assignmentId, score.score]));
      return [
        row.studentId,
        row.order,
        row.name,
        row.nickname ?? "",
        ...preview.columns.map((column) => byAssignment.get(column.assignmentId) ?? null),
        row.weightedPercent,
        row.gradeLabel,
        row.missingMappedCount,
      ];
    }),
  ];
  const assignments: (string | number | null)[][] = [
    ["AssignmentID", "Name", "CategoryID", "Category", "MaxScore"],
    ...preview.columns.map((column) => [
      column.assignmentId,
      column.name,
      column.categoryId,
      column.categoryName,
      column.maxScore,
    ]),
  ];
  const metadata: (string | number | null)[][] = [
    ["SchemaVersion", 1],
    ["ClassroomID", preview.classroom.id],
    ["ClassroomName", preview.classroom.name],
    ["AcademicYear", preview.academicYear],
    ["TermID", preview.term?.id ?? ""],
    ["TermName", preview.term?.name ?? ""],
    ["SourceRevision", input.sourceRevision],
    ["SyncRevision", input.targetRevision],
    ["JobKey", input.jobKey],
    ["SyncedAt", input.syncedAt],
  ];
  return { scores, assignments, metadata };
}

async function releaseWorkbookLock(workbookId: string, lockKey: string, data: { status: string; lastErrorCode?: string | null }) {
  await db.classroomGradebookSheet.updateMany({
    where: { id: workbookId, syncLockKey: lockKey },
    data: {
      status: data.status,
      lastErrorCode: data.lastErrorCode ?? null,
      syncLockKey: null,
      syncLockExpiresAt: null,
    },
  });
}

async function processSyncJob(input: {
  jobId: string;
  classroomId: string;
  userId: string;
  workbookId: string;
  sourceRevision: string;
  jobKey: string;
}) {
  const claimed = await db.gradebookSheetSyncJob.updateMany({
    where: {
      id: input.jobId,
      OR: [
        { status: { in: ["PENDING", "FAILED"] } },
        { status: "PROCESSING", startedAt: { lt: new Date(Date.now() - SYNC_LOCK_MS) } },
      ],
    },
    data: {
      status: "PROCESSING",
      attempts: { increment: 1 },
      startedAt: new Date(),
      completedAt: null,
      lastErrorCode: null,
    },
  });
  if (claimed.count === 0) {
    return db.gradebookSheetSyncJob.findUnique({ where: { id: input.jobId } });
  }

  const lockExpiresAt = new Date(Date.now() + SYNC_LOCK_MS);
  const lock = await db.classroomGradebookSheet.updateMany({
    where: {
      id: input.workbookId,
      OR: [
        { status: { not: "SYNCING" } },
        { syncLockExpiresAt: null },
        { syncLockExpiresAt: { lt: new Date() } },
      ],
    },
    data: { status: "SYNCING", syncLockKey: input.jobKey, syncLockExpiresAt: lockExpiresAt, lastErrorCode: null },
  });
  if (lock.count === 0) {
    await db.gradebookSheetSyncJob.update({ where: { id: input.jobId }, data: { status: "PENDING", startedAt: null } });
    return db.gradebookSheetSyncJob.findUnique({ where: { id: input.jobId } });
  }

  try {
    const current = await getClassroomGradebookWorkspace({
      classroomId: input.classroomId,
      userId: input.userId,
      includeAvailableFiles: false,
    });
    if (
      !current?.workbook ||
      current.workbook.id !== input.workbookId ||
      !current.preview.ready ||
      current.preview.sourceRevision !== input.sourceRevision
    ) {
      await db.gradebookSheetSyncJob.update({
        where: { id: input.jobId },
        data: { status: "STALE", completedAt: new Date(), lastErrorCode: "GRADEBOOK_PREVIEW_STALE" },
      });
      await releaseWorkbookLock(input.workbookId, input.jobKey, { status: "LINKED" });
      return db.gradebookSheetSyncJob.findUnique({ where: { id: input.jobId } });
    }

    const targetRevision = current.workbook.syncRevision + 1;
    const syncedAt = new Date().toISOString();
    await db.gradebookSheetSyncJob.update({
      where: { id: input.jobId },
      data: { targetRevision },
    });
    const matrices = snapshotMatrices(current.preview, {
      sourceRevision: input.sourceRevision,
      targetRevision,
      jobKey: input.jobKey,
      syncedAt,
    });
    const previousJob = current.workbook.syncRevision > 0
      ? await db.gradebookSheetSyncJob.findFirst({
          where: {
            workbookId: input.workbookId,
            targetRevision: current.workbook.syncRevision,
            status: "SUCCEEDED",
          },
        })
      : null;
    const previousResult = previousJob?.result as { syncedAt?: string } | null | undefined;
    const previousExport = previousJob && previousResult?.syncedAt
      ? {
          sourceRevision: previousJob.sourceRevision,
          jobKey: previousJob.idempotencyKey,
          ...snapshotMatrices(previousJob.snapshot as GradebookPreview, {
            sourceRevision: previousJob.sourceRevision,
            targetRevision: previousJob.targetRevision,
            jobKey: previousJob.idempotencyKey,
            syncedAt: previousResult.syncedAt,
          }),
        }
      : undefined;
    const remote = await writeGoogleGradebookSnapshot(input.userId, {
      spreadsheetId: current.workbook.spreadsheetId,
      sourceRevision: input.sourceRevision,
      jobKey: input.jobKey,
      previousExport,
      ...matrices,
    });
    const completedAt = new Date();
    await db.$transaction([
      db.classroomGradebookSheet.update({
        where: { id: input.workbookId },
        data: {
          syncRevision: targetRevision,
          lastSyncedSourceRevision: input.sourceRevision,
          lastSyncedAt: completedAt,
          status: "LINKED",
          lastErrorCode: null,
          syncLockKey: null,
          syncLockExpiresAt: null,
        },
      }),
      db.gradebookSheetSyncJob.update({
        where: { id: input.jobId },
        data: {
          status: "SUCCEEDED",
          targetRevision,
          completedAt,
          lastErrorCode: null,
          result: {
            spreadsheetId: remote.spreadsheetId,
            verifiedSourceRevision: remote.verifiedSourceRevision,
            verifiedJobKey: remote.verifiedJobKey,
            syncedAt,
          },
        },
      }),
    ]);
    return db.gradebookSheetSyncJob.findUnique({ where: { id: input.jobId } });
  } catch (error) {
    const code = error instanceof Error ? error.message.split(":")[0] : "GRADEBOOK_SYNC_FAILED";
    await db.gradebookSheetSyncJob.update({
      where: { id: input.jobId },
      data: { status: "FAILED", completedAt: new Date(), lastErrorCode: code },
    });
    await releaseWorkbookLock(input.workbookId, input.jobKey, { status: "ERROR", lastErrorCode: code });
    return db.gradebookSheetSyncJob.findUnique({ where: { id: input.jobId } });
  }
}

export async function confirmGoogleGradebookSync(input: {
  classroomId: string;
  userId: string;
  sourceRevision: string;
}) {
  const workspace = await getClassroomGradebookWorkspace({
    classroomId: input.classroomId,
    userId: input.userId,
    includeAvailableFiles: false,
  });
  if (!workspace) return { ok: false as const, code: "CLASSROOM_NOT_FOUND" };
  if (!workspace.connected) return { ok: false as const, code: "GOOGLE_WORKSPACE_NOT_CONNECTED" };
  if (!workspace.workbook) return { ok: false as const, code: "GRADEBOOK_WORKBOOK_NOT_LINKED" };
  if (!workspace.preview.ready) return { ok: false as const, code: "GRADEBOOK_SYNC_NOT_READY" };
  if (workspace.preview.sourceRevision !== input.sourceRevision) {
    return { ok: false as const, code: "GRADEBOOK_PREVIEW_STALE", preview: workspace.preview };
  }

  const jobKey = idempotencyKey(
    workspace.workbook.id,
    workspace.workbook.spreadsheetId,
    input.sourceRevision
  );
  let job = await db.gradebookSheetSyncJob.findUnique({ where: { idempotencyKey: jobKey } });
  if (!job) {
    try {
      job = await db.gradebookSheetSyncJob.create({
        data: {
          workbookId: workspace.workbook.id,
          idempotencyKey: jobKey,
          sourceRevision: input.sourceRevision,
          targetRevision: 0,
          status: "PENDING",
          requestedById: input.userId,
          snapshot: JSON.parse(JSON.stringify(workspace.preview)),
        },
      });
    } catch {
      job = await db.gradebookSheetSyncJob.findUnique({ where: { idempotencyKey: jobKey } });
      if (!job) throw new Error("GRADEBOOK_SYNC_JOB_CREATE_FAILED");
    }
  }
  if (job.status === "SUCCEEDED") return { ok: true as const, job, idempotent: true };
  if (job.status === "STALE") return { ok: false as const, code: "GRADEBOOK_PREVIEW_STALE" };

  const processed = await processSyncJob({
    jobId: job.id,
    classroomId: input.classroomId,
    userId: input.userId,
    workbookId: workspace.workbook.id,
    sourceRevision: input.sourceRevision,
    jobKey,
  });
  if (!processed) return { ok: false as const, code: "GRADEBOOK_SYNC_FAILED" };
  if (processed.status === "SUCCEEDED") return { ok: true as const, job: processed, idempotent: false };
  return {
    ok: false as const,
    code: processed.status === "PENDING" || processed.status === "PROCESSING"
      ? "GRADEBOOK_SYNC_IN_PROGRESS"
      : processed.lastErrorCode ?? "GRADEBOOK_SYNC_FAILED",
    job: processed,
  };
}
