import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createAppErrorResponse, INTERNAL_ERROR_MESSAGE } from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { gradeLineTextSubmissionWithAi } from "@/lib/line-bot/ai-grading";
import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { parseGradingRubric } from "@/lib/grading-rubric";
import { inspectSubmissionFile } from "@/lib/assignment-submission-files";
import { readPrivateAssignmentFile } from "@/lib/storage/private-assignment-files";
import { buildRateLimitKey, consumeRateLimit, createRateLimitResponse, getRequestClientIdentifier } from "@/lib/security/rate-limit";
import { logAuditEvent } from "@/lib/security/audit-log";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
    const { id, assignmentId } = await params;
    const session = await auth();
    if (!session?.user?.id) return createAppErrorResponse("AUTH_REQUIRED", "กรุณาเข้าสู่ระบบ", 401);
    if (!isTeacherOrAdmin(session.user.role)) return createAppErrorResponse("FORBIDDEN", "ไม่มีสิทธิ์ตรวจงาน", 403);

    const body = await req.json().catch(() => null) as { submissionId?: unknown } | null;
    if (typeof body?.submissionId !== "string" || !/^[0-9a-f]{24}$/i.test(body.submissionId)) {
        return createAppErrorResponse("INVALID_PAYLOAD", "รหัสงานที่ส่งไม่ถูกต้อง", 400);
    }
    const rate = consumeRateLimit({
        bucket: "assignment-ai-review-retry",
        key: buildRateLimitKey(getRequestClientIdentifier(req), session.user.id, body.submissionId),
        limit: 5,
        windowMs: 60 * 60_000,
    });
    if (!rate.allowed) return createRateLimitResponse(rate.retryAfterSeconds);

    try {
        const submission = await db.assignmentSubmission.findFirst({
            where: { id: body.submissionId, assignmentId, assignment: { classId: id, classroom: { teacherId: session.user.id } } },
            select: {
                id: true, studentId: true, content: true, gradingRubricSnapshot: true,
                assignment: { select: {
                    id: true, classId: true, name: true, description: true, type: true, maxScore: true, gradingRubric: true,
                } },
            },
        });
        if (!submission) return createAppErrorResponse("NOT_FOUND", "ไม่พบงานที่ส่ง", 404);
        const parsed = parseStudentTextSubmissionContent(submission.content);
        if (parsed?.submittedVia !== "web" || parsed.teacherReview || submission.assignment.type !== "homework") {
            return createAppErrorResponse("INVALID_PAYLOAD", "งานนี้ไม่อยู่ในสถานะที่ตรวจ AI ซ้ำได้", 400);
        }
        const attachments = await Promise.all((parsed.files ?? []).map(async (file) => {
            const ledger = await db.assignmentSubmissionFile.findUnique({ where: { fileId: file.id } });
            if (!ledger || ledger.status !== "attached" || ledger.submissionId !== submission.id
                || ledger.classId !== id || ledger.assignmentId !== assignmentId || ledger.studentId !== submission.studentId
                || ledger.fileName !== file.name || ledger.contentType !== file.contentType || ledger.size !== file.size
                || ledger.expiresAt <= new Date() || !ledger.storageKey) throw new Error("SUBMISSION_FILE_UNAVAILABLE");
            const bytes = await readPrivateAssignmentFile(ledger.storageKey);
            if (bytes.byteLength !== file.size || inspectSubmissionFile(bytes) !== file.contentType) throw new Error("SUBMISSION_FILE_UNAVAILABLE");
            return { name: file.name, contentType: file.contentType, bytes };
        }));
        const grade = await gradeLineTextSubmissionWithAi({
            assignmentName: submission.assignment.name,
            assignmentDescription: submission.assignment.description,
            maxScore: submission.assignment.maxScore,
            studentAnswer: parsed.text,
            rubric: parseGradingRubric(submission.assignment.gradingRubric, submission.assignment.maxScore),
            attachments,
        });
        if (grade.status !== "graded") {
            return NextResponse.json({ success: false, reason: grade.reason }, { status: 503, headers: { "Cache-Control": "no-store" } });
        }
        const content = JSON.stringify({ ...(JSON.parse(submission.content!) as Record<string, unknown>), aiPreliminaryGrading: grade });
        const saved = await db.assignmentSubmission.updateMany({ where: { id: submission.id, content: submission.content }, data: { content, gradingRubricSnapshot: submission.assignment.gradingRubric ?? undefined } });
        if (saved.count !== 1) return createAppErrorResponse("INVALID_PAYLOAD", "งานนี้มีการเปลี่ยนแปลง กรุณาโหลดหน้าใหม่", 409);
        logAuditEvent({ actorUserId: session.user.id, action: "student.assignment_ai_grade.retried", category: "classroom", targetType: "assignmentSubmission", targetId: submission.id, metadata: { classroomId: id, assignmentId, studentId: submission.studentId, aiModel: grade.model } });
        return NextResponse.json({ success: true, content }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        if (error instanceof Error && error.message === "SUBMISSION_FILE_UNAVAILABLE") return createAppErrorResponse("NOT_FOUND", "ไฟล์แนบไม่พร้อมใช้งาน", 404);
        console.error("[ASSIGNMENT_AI_REVIEW_RETRY]", error instanceof Error ? error.name : "UnknownError");
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
