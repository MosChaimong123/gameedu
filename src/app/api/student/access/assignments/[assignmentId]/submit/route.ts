import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createAppErrorResponse, INTERNAL_ERROR_MESSAGE } from "@/lib/api-error";
import { getStudentAccessSession } from "@/lib/auth/student-access-session";
import { buildWebTextSubmissionContent, parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { logAuditEvent } from "@/lib/security/audit-log";
import { buildRateLimitKey, consumeRateLimit, createRateLimitResponse, getRequestClientIdentifier } from "@/lib/security/rate-limit";
import { gradeLineTextSubmissionWithAi } from "@/lib/line-bot/ai-grading";
import { parseGradingRubric } from "@/lib/grading-rubric";
import { parseSubmissionFiles } from "@/lib/assignment-submission-files";
import { getAssignmentFileRetentionDays } from "@/lib/storage/assignment-file-retention";
import { readPrivateAssignmentFile, verifyPrivateAssignmentFile } from "@/lib/storage/private-assignment-files";

export async function POST(req: Request, { params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  const accessSession = await getStudentAccessSession("student:write");
  if (!accessSession) return createAppErrorResponse("AUTH_REQUIRED", "กรุณาเข้าสู่ระบบนักเรียนอีกครั้ง", 401);

  const rateLimit = consumeRateLimit({
    bucket: "student-assignment-web-submit",
    key: buildRateLimitKey(getRequestClientIdentifier(req), accessSession.studentId, assignmentId),
    limit: 20,
    windowMs: 60_000,
  });
  if (!rateLimit.allowed) return createRateLimitResponse(rateLimit.retryAfterSeconds);

  try {
    const body = await req.json().catch(() => null) as { content?: unknown; requestId?: unknown; files?: unknown } | null;
    if (typeof body?.content !== "string" || body.content.length > 5000) return createAppErrorResponse("INVALID_PAYLOAD", "คำตอบต้องมีไม่เกิน 5,000 ตัวอักษร", 400);
    if (body.requestId !== undefined && (typeof body.requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.requestId))) {
      return createAppErrorResponse("INVALID_PAYLOAD", "รหัสคำขอส่งงานไม่ถูกต้อง", 400);
    }
    const files = parseSubmissionFiles(body.files);
    if (!files) return createAppErrorResponse("INVALID_PAYLOAD", "ไฟล์แนบไม่ถูกต้อง (แนบได้สูงสุด 5 ไฟล์และรวมไม่เกิน 20 MB)", 400);
    if (!body.content.trim() && files.length === 0) return createAppErrorResponse("INVALID_PAYLOAD", "พิมพ์คำตอบหรือแนบไฟล์ก่อนส่ง", 400);

    const assignment = await db.assignment.findFirst({
      where: { id: assignmentId, classId: accessSession.classId, visible: true },
      select: {
        id: true, name: true, description: true, type: true, maxScore: true, deadline: true, gradingRubric: true,
      },
    });
    if (!assignment) return createAppErrorResponse("NOT_FOUND", "ไม่พบงานนี้", 404);
    if (assignment.type === "quiz" || assignment.type === "worksheet" || assignment.type === "checklist" || assignment.type === "score") {
      return createAppErrorResponse("INVALID_PAYLOAD", "งานประเภทนี้ต้องส่งผ่านหน้าแบบฝึกหรือรายการตรวจของงาน", 400);
    }
    const submittedAt = new Date();
    if (assignment.deadline && submittedAt >= assignment.deadline) {
      return createAppErrorResponse("FORBIDDEN", "เลยกำหนดส่งแล้ว", 403);
    }

    const existing = await db.assignmentSubmission.findUnique({
      where: { studentId_assignmentId: { studentId: accessSession.studentId, assignmentId } },
      select: { id: true, content: true, score: true, submittedAt: true },
    });
    const parsedExisting = parseStudentTextSubmissionContent(existing?.content);
    const verifiedFileKeys = new Map<string, string>();
    for (const file of files) {
      const ledger = await db.assignmentSubmissionFile.findUnique({ where: { fileId: file.id } });
      if (!ledger || !ledger.storageKey || ledger.classId !== accessSession.classId
        || ledger.assignmentId !== assignmentId || ledger.studentId !== accessSession.studentId
        || ledger.fileName !== file.name || ledger.contentType !== file.contentType || ledger.size !== file.size
        || !(ledger.status === "staged" || (ledger.status === "attached" && ledger.submissionId === existing?.id))
        || ledger.expiresAt <= submittedAt) {
        return createAppErrorResponse("INVALID_PAYLOAD", "ไฟล์แนบไม่พร้อมใช้งาน กรุณาแนบใหม่", 400);
      }
      const valid = await verifyPrivateAssignmentFile(ledger.storageKey, file.size, file.contentType).catch(() => false);
      if (!valid) return createAppErrorResponse("INVALID_PAYLOAD", "ไม่พบไฟล์แนบหรือไฟล์ไม่ตรงกับข้อมูล กรุณาแนบใหม่", 400);
      verifiedFileKeys.set(file.id, ledger.storageKey);
    }
    if (body.requestId && parsedExisting?.requestId === body.requestId && existing) {
      const retainUntil = new Date(submittedAt.getTime() + getAssignmentFileRetentionDays() * 24 * 60 * 60 * 1000);
      await db.assignmentSubmissionFile.updateMany({ where: { fileId: { in: files.map((file) => file.id) } }, data: { status: "attached", submissionId: existing.id, expiresAt: retainUntil } });
      return NextResponse.json({ success: true, submissionId: existing.id, revision: parsedExisting.revisions?.at(-1)?.revision ?? 1, submittedAt: existing.submittedAt.toISOString() }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }
    const previousRevision = parseStudentTextSubmissionContent(existing?.content)?.revisions?.at(-1)?.revision
      ?? (existing?.content ? 1 : 0);
    const rubric = parseGradingRubric(assignment.gradingRubric, assignment.maxScore) ?? null;
    const studentAnswer = body.content.trim();
    const aiPreliminaryGrading = assignment.type === "homework" && (studentAnswer || files.length > 0)
      ? await (async () => {
          try { return await gradeLineTextSubmissionWithAi({
          assignmentName: assignment.name,
          assignmentDescription: assignment.description,
          maxScore: assignment.maxScore,
          studentAnswer,
          rubric,
          attachments: await Promise.all(files.map(async (file) => {
            const key = verifiedFileKeys.get(file.id);
            if (!key) throw new Error("VERIFIED_SUBMISSION_FILE_MISSING");
            return { name: file.name, contentType: file.contentType, bytes: await readPrivateAssignmentFile(key) };
          })),
          }); } catch { return { status: "unavailable" as const, reason: "generation_failed" as const }; }
        })()
      : { status: "unavailable" as const, reason: "not_requested" as const };
    const content = buildWebTextSubmissionContent(body.content.trim(), existing?.content, submittedAt.toISOString(), aiPreliminaryGrading, body.requestId as string | undefined, files);
    const submission = await db.assignmentSubmission.upsert({
      where: { studentId_assignmentId: { studentId: accessSession.studentId, assignmentId } },
      create: { studentId: accessSession.studentId, assignmentId, score: 0, content, submittedAt, gradingRubricSnapshot: assignment.gradingRubric },
      update: { content, submittedAt, gradingRubricSnapshot: assignment.gradingRubric },
      select: { id: true },
    });

    const retainedFileIds = new Set(files.map((file) => file.id));
    const retentionExpiry = new Date(submittedAt.getTime() + getAssignmentFileRetentionDays() * 24 * 60 * 60 * 1000);
    if (files.length) await db.assignmentSubmissionFile.updateMany({ where: { fileId: { in: files.map((file) => file.id) } }, data: { status: "attached", submissionId: submission.id, expiresAt: retentionExpiry } });
    for (const oldFile of parsedExisting?.files ?? []) {
      if (retainedFileIds.has(oldFile.id)) continue;
      await db.assignmentSubmissionFile.updateMany({ where: { fileId: oldFile.id, studentId: accessSession.studentId }, data: { status: "delete_pending", expiresAt: submittedAt } });
    }

    logAuditEvent({
      action: existing ? "student.assignment.web_submission.resubmitted" : "student.assignment.web_submission.created",
      category: "classroom",
      status: "success",
      targetType: "assignmentSubmission",
      targetId: submission.id,
      metadata: { classroomId: accessSession.classId, assignmentId, studentId: accessSession.studentId, revision: previousRevision + 1 },
    });

    return NextResponse.json({ success: true, submissionId: submission.id, revision: previousRevision + 1, submittedAt: submittedAt.toISOString() }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("[STUDENT_ASSIGNMENT_WEB_SUBMIT]", error);
    return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
  }
}
