import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { getStudentAccessSession } from "@/lib/auth/student-access-session";
import { inspectSubmissionFile } from "@/lib/assignment-submission-files";
import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { readPrivateAssignmentFile } from "@/lib/storage/private-assignment-files";
import { createAppErrorResponse, INTERNAL_ERROR_MESSAGE } from "@/lib/api-error";
import { buildRateLimitKey, consumeRateLimit, createRateLimitResponse, getRequestClientIdentifier } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ submissionId: string; fileId: string }> }) {
    const { submissionId, fileId } = await params;
    const userSession = await auth();
    const studentSession = userSession?.user ? null : await getStudentAccessSession("student:read");
    if (!userSession?.user?.id && !studentSession) return createAppErrorResponse("AUTH_REQUIRED", "กรุณาเข้าสู่ระบบก่อนเปิดไฟล์", 401);
    const actorId = userSession?.user?.id ?? studentSession!.studentId;
    const rate = consumeRateLimit({ bucket: "assignment-submission-file-read", key: buildRateLimitKey(getRequestClientIdentifier(_request), actorId, submissionId), limit: 60, windowMs: 60_000 });
    if (!rate.allowed) return createRateLimitResponse(rate.retryAfterSeconds);

    try {
        const submission = await db.assignmentSubmission.findUnique({
            where: { id: submissionId },
            select: {
                id: true,
                studentId: true,
                content: true,
                assignment: { select: { id: true, classId: true, classroom: { select: { teacherId: true } } } },
            },
        });
        if (!submission) return createAppErrorResponse("NOT_FOUND", "ไม่พบไฟล์นี้", 404);

        if (userSession?.user?.id) {
            const isAdmin = userSession.user.role === "ADMIN";
            if (!isTeacherOrAdmin(userSession.user.role) || (!isAdmin && submission.assignment.classroom.teacherId !== userSession.user.id)) {
                return createAppErrorResponse("FORBIDDEN", "ไม่มีสิทธิ์เปิดไฟล์นี้", 403);
            }
        } else if (!studentSession || studentSession.studentId !== submission.studentId || studentSession.classId !== submission.assignment.classId) {
            return createAppErrorResponse("FORBIDDEN", "ไม่มีสิทธิ์เปิดไฟล์นี้", 403);
        }

        const parsed = parseStudentTextSubmissionContent(submission.content);
        const file = parsed?.files?.find((item) => item.id === fileId);
        if (!file) return createAppErrorResponse("NOT_FOUND", "ไม่พบไฟล์นี้", 404);
        const ledger = await db.assignmentSubmissionFile.findUnique({ where: { fileId } });
        if (!ledger || ledger.status !== "attached" || ledger.submissionId !== submission.id
            || ledger.classId !== submission.assignment.classId || ledger.assignmentId !== submission.assignment.id
            || ledger.studentId !== submission.studentId || ledger.fileName !== file.name
            || ledger.contentType !== file.contentType || ledger.size !== file.size || ledger.expiresAt <= new Date() || !ledger.storageKey) {
            return createAppErrorResponse("NOT_FOUND", "ไฟล์ไม่พร้อมใช้งาน", 404);
        }
        const bytes = await readPrivateAssignmentFile(ledger.storageKey);
        if (bytes.byteLength !== file.size || inspectSubmissionFile(bytes) !== file.contentType) return createAppErrorResponse("NOT_FOUND", "ไฟล์ไม่พร้อมใช้งาน", 404);

        return new NextResponse(new Uint8Array(bytes), {
            headers: {
                "Content-Type": file.contentType,
                "Content-Length": String(bytes.byteLength),
                "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
                "Cache-Control": "private, no-store, max-age=0",
                "X-Content-Type-Options": "nosniff",
                "Content-Security-Policy": "sandbox; default-src 'none';",
                "Referrer-Policy": "no-referrer",
            },
        });
    } catch (error) {
        console.error("[ASSIGNMENT_SUBMISSION_FILE_READ]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
