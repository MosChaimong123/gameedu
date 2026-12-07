import { db } from "@/lib/db";
import { logAuditEvent } from "@/lib/security/audit-log";
import { deletePrivateAssignmentFile } from "@/lib/storage/private-assignment-files";

export function getAssignmentFileRetentionDays() {
  const parsed = Number.parseInt(process.env.ASSIGNMENT_FILE_RETENTION_DAYS ?? "365", 10);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(parsed, 3650)) : 365;
}

export async function cleanupExpiredAssignmentFiles(limit = 100) {
  const asOf = new Date();
  const files = await db.assignmentSubmissionFile.findMany({
    where: { status: { in: ["uploading", "staged", "attached", "delete_pending"] }, expiresAt: { lte: asOf } },
    orderBy: { expiresAt: "asc" },
    take: Math.max(1, Math.min(limit, 500)),
    select: { id: true, fileId: true, storageKey: true, status: true },
  });
  let deleted = 0;
  let failed = 0;
  for (const file of files) {
    if (!file.storageKey) {
      await db.assignmentSubmissionFile.update({ where: { id: file.id }, data: {
        status: "deleted", classId: null, assignmentId: null, studentId: null, submissionId: null,
        fileName: "", contentType: "application/octet-stream", size: 0, lastCleanupAt: asOf,
      } });
      deleted += 1;
      continue;
    }
    try {
      await deletePrivateAssignmentFile(file.storageKey);
      await db.assignmentSubmissionFile.update({ where: { id: file.id }, data: {
        status: "deleted", storageKey: "", classId: null, assignmentId: null, studentId: null,
        submissionId: null, fileName: "", contentType: "application/octet-stream", size: 0,
        cleanupAttempts: { increment: 1 }, lastCleanupAt: asOf,
      } });
      deleted += 1;
    } catch {
      await db.assignmentSubmissionFile.update({ where: { id: file.id }, data: {
        status: "delete_pending", expiresAt: new Date(asOf.getTime() + 6 * 60 * 60 * 1000),
        cleanupAttempts: { increment: 1 }, lastCleanupAt: asOf,
      } }).catch(() => undefined);
      failed += 1;
    }
  }
  logAuditEvent({
    action: "classroom.assignment_submission_file.retention_cleanup",
    category: "classroom", targetType: "assignmentSubmissionFile",
    metadata: { scanned: files.length, deleted, failed, asOf: asOf.toISOString() },
    status: failed ? "error" : "success",
  });
  return { scanned: files.length, deleted, failed, asOf };
}
