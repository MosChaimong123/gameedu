import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createAppErrorResponse, INTERNAL_ERROR_MESSAGE } from "@/lib/api-error";
import { getStudentAccessSession } from "@/lib/auth/student-access-session";
import { buildRateLimitKey, consumeRateLimit, createRateLimitResponse, getRequestClientIdentifier } from "@/lib/security/rate-limit";
import { createAssignmentFileId, getAssignmentSubmissionObjectKey, storePrivateAssignmentFile } from "@/lib/storage/private-assignment-files";
import { inspectSubmissionFile, sanitizeSubmissionFileName, SUBMISSION_FILE_TYPES } from "@/lib/assignment-submission-files";
import { logAuditEvent } from "@/lib/security/audit-log";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ assignmentId: string }> }) {
    const session = await getStudentAccessSession("student:write");
    if (!session) return createAppErrorResponse("AUTH_REQUIRED", "กรุณาเข้าสู่ระบบนักเรียนอีกครั้ง", 401);
    const { assignmentId } = await params;
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 10 * 1024 * 1024 + 64 * 1024) return createAppErrorResponse("FILE_TOO_LARGE", "ไฟล์ต้องมีขนาดไม่เกิน 10 MB", 413);
    const rate = consumeRateLimit({ bucket: "assignment-submission-file", key: buildRateLimitKey(getRequestClientIdentifier(request), session.studentId, assignmentId), limit: 20, windowMs: 60_000 });
    if (!rate.allowed) return createRateLimitResponse(rate.retryAfterSeconds);

    try {
        const assignment = await db.assignment.findFirst({
            where: { id: assignmentId, classId: session.classId, visible: true },
            select: { id: true, type: true, deadline: true },
        });
        if (!assignment) return createAppErrorResponse("NOT_FOUND", "ไม่พบงานนี้", 404);
        if (["quiz", "worksheet", "checklist", "score"].includes(assignment.type.toLowerCase())) return createAppErrorResponse("INVALID_PAYLOAD", "งานประเภทนี้ยังไม่รองรับการแนบไฟล์", 400);
        if (assignment.deadline && assignment.deadline <= new Date()) return createAppErrorResponse("FORBIDDEN", "เลยกำหนดส่งแล้ว", 403);

        const formData = await request.formData();
        const file = formData.get("file");
        if (!(file instanceof File) || file.size < 1) return createAppErrorResponse("NO_FILE", "เลือกไฟล์ก่อนแนบ", 400);
        if (file.size > 10 * 1024 * 1024) return createAppErrorResponse("FILE_TOO_LARGE", "ไฟล์ต้องมีขนาดไม่เกิน 10 MB", 413);
        if (!(file.type in SUBMISSION_FILE_TYPES)) return createAppErrorResponse("UNSUPPORTED_FILE_TYPE", "รองรับเฉพาะ JPG, PNG, WebP และ PDF", 415);

        const bytes = Buffer.from(await file.arrayBuffer());
        const detectedType = inspectSubmissionFile(bytes);
        if (!detectedType || detectedType !== file.type) return createAppErrorResponse("UNSUPPORTED_FILE_TYPE", "ชนิดไฟล์จริงไม่ตรงกับไฟล์ที่เลือก", 415);
        if (bytes.byteLength > SUBMISSION_FILE_TYPES[detectedType].maxBytes) return createAppErrorResponse("FILE_TOO_LARGE", "ขนาดไฟล์เกินกำหนดสำหรับชนิดนี้", 413);

        const fileId = createAssignmentFileId();
        const key = getAssignmentSubmissionObjectKey({ classId: session.classId, assignmentId, studentId: session.studentId, fileId, extension: SUBMISSION_FILE_TYPES[detectedType].extension });
        const descriptor = { id: fileId, name: sanitizeSubmissionFileName(file.name), contentType: detectedType, size: bytes.byteLength };
        const uploadedAt = new Date();
        await db.assignmentSubmissionFile.create({ data: {
            fileId, storageKey: key, classId: session.classId, assignmentId, studentId: session.studentId,
            fileName: descriptor.name, contentType: detectedType, size: bytes.byteLength,
            status: "uploading", uploadedAt, expiresAt: new Date(uploadedAt.getTime() + 24 * 60 * 60 * 1000),
        } });
        await storePrivateAssignmentFile(key, bytes, detectedType);
        await db.assignmentSubmissionFile.update({ where: { fileId }, data: { status: "staged" } });
        logAuditEvent({ action: "assignment_submission_file.uploaded", category: "classroom", targetType: "assignmentSubmissionFile", targetId: fileId, metadata: { assignmentId, classroomId: session.classId, studentId: session.studentId, contentType: detectedType, size: bytes.byteLength } });
        return NextResponse.json(descriptor, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    } catch (error) {
        console.error("[ASSIGNMENT_SUBMISSION_FILE_UPLOAD]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
