import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createAppErrorResponse } from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { logAuditEvent } from "@/lib/security/audit-log";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; studentId: string }> }) {
    const session = await auth();
    if (!session?.user?.id) return createAppErrorResponse("AUTH_REQUIRED", "Authentication required", 401);
    if (!isTeacherOrAdmin(session.user.role)) return createAppErrorResponse("FORBIDDEN", "Forbidden", 403);
    const { id, studentId } = await params;
    if (!/^[a-f\d]{24}$/i.test(id) || !/^[a-f\d]{24}$/i.test(studentId)) return createAppErrorResponse("NOT_FOUND", "Not found", 404);
    const classroom = await db.classroom.findFirst({ where: { id, teacherId: session.user.id }, select: { id: true } });
    if (!classroom) return createAppErrorResponse("NOT_FOUND", "Not found", 404);
    const student = await db.student.findFirst({ where: { id: studentId, classId: id }, select: { userId: true } });
    if (!student?.userId) return createAppErrorResponse("INVALID_PAYLOAD", "Student is not linked", 409);
    const linkedUserId = student.userId;
    const changed = await db.$transaction(async (tx) => {
        const result = await tx.student.updateMany({ where: { id: studentId, classId: id, userId: linkedUserId }, data: { userId: null } });
        if (result.count !== 1) return false;
        await tx.classroomJoinRequest.updateMany({
            where: { classId: id, studentId, userId: linkedUserId, status: "APPROVED" },
            data: { status: "CANCELLED", reviewedAt: new Date() },
        });
        return true;
    });
    if (!changed) return createAppErrorResponse("INVALID_PAYLOAD", "Link changed", 409);
    logAuditEvent({ actorUserId: session.user.id, action: "classroom.student.account_unlinked", category: "auth", status: "success", targetType: "student", targetId: studentId, metadata: { classroomId: id } });
    return NextResponse.json({ success: true });
}
