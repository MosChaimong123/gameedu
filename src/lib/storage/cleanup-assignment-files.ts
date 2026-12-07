import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { db } from "@/lib/db";
import { SUBMISSION_FILE_TYPES } from "@/lib/assignment-submission-files";
import { deletePrivateAssignmentFile, getAssignmentSubmissionObjectKey } from "@/lib/storage/private-assignment-files";
import { logAuditEvent } from "@/lib/security/audit-log";

export async function cleanupAssignmentSubmissionFiles(
    records: Array<{ classId: string; assignmentId: string; studentId: string; content: string | null }>
): Promise<{ deleted: number; failed: number }> {
    const references = records.flatMap((record) => {
        const files = parseStudentTextSubmissionContent(record.content)?.files ?? [];
        return files.map((file) => ({
            fileId: file.id,
            fallbackKey: getAssignmentSubmissionObjectKey({
                classId: record.classId,
                assignmentId: record.assignmentId,
                studentId: record.studentId,
                fileId: file.id,
                extension: SUBMISSION_FILE_TYPES[file.contentType].extension,
            }),
        }));
    });
    const ledgers = references.length ? await db.assignmentSubmissionFile.findMany({ where: { fileId: { in: [...new Set(references.map((item) => item.fileId))] }, status: { not: "deleted" } }, select: { fileId: true, storageKey: true } }) : [];
    const ledgerKeys = new Map(ledgers.flatMap((item) => item.storageKey ? [[item.fileId, item.storageKey] as const] : []));
    const trackedIds = [...ledgerKeys.keys()];
    if (trackedIds.length) await db.assignmentSubmissionFile.updateMany({ where: { fileId: { in: trackedIds } }, data: { status: "delete_pending", expiresAt: new Date() } });
    const targets = [...new Map(references.map((item) => [item.fileId, { fileId: item.fileId, key: ledgerKeys.get(item.fileId) ?? item.fallbackKey, tracked: ledgerKeys.has(item.fileId) }])).values()];
    const results = await Promise.allSettled(targets.map((item) => deletePrivateAssignmentFile(item.key)));
    await Promise.allSettled(results.map((result, index) => {
        const target = targets[index];
        if (!target.tracked) return Promise.resolve();
        return db.assignmentSubmissionFile.update({ where: { fileId: target.fileId }, data: result.status === "fulfilled"
            ? { status: "deleted", storageKey: "", classId: null, assignmentId: null, studentId: null, submissionId: null, fileName: "", contentType: "application/octet-stream", size: 0, lastCleanupAt: new Date() }
            : { status: "delete_pending", expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000), cleanupAttempts: { increment: 1 }, lastCleanupAt: new Date() } });
    }));
    const failed = results.filter((result) => result.status === "rejected").length;
    const outcome = { deleted: results.length - failed, failed };
    if (targets.length) logAuditEvent({ action: "classroom.assignment_submission_file.deleted_with_parent", category: "classroom", targetType: "assignmentSubmissionFile", metadata: outcome, status: failed ? "error" : "success" });
    return outcome;
}
