import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createAppErrorResponse, AUTH_REQUIRED_MESSAGE, FORBIDDEN_MESSAGE, NOT_FOUND_MESSAGE, INTERNAL_ERROR_MESSAGE } from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { logAuditEvent } from "@/lib/security/audit-log";
import { pushLineText } from "@/lib/line-bot/client";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; groupId: string }> }) {
    const session = await auth();
    if (!session?.user?.id) return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    if (!isTeacherOrAdmin(session.user.role)) return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);

    const { id, groupId } = await params;
    const classroom = await db.classroom.findFirst({ where: { id, teacherId: session.user.id }, select: { id: true, name: true } });
    if (!classroom) return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);

    try {
        const result = await db.$transaction(async (tx) => {
            const group = await tx.lineBotGroup.findFirst({
                where: { id: groupId, classroomId: id, isActive: true },
                select: { lineGroupId: true },
            });
            if (!group) return null;
            const updated = await tx.lineBotGroup.updateMany({
                where: { id: groupId, classroomId: id, isActive: true },
                data: { classroomId: null },
            });
            if (updated.count === 0) return null;
            await tx.lineStudentBinding.deleteMany({ where: { lineGroupId: group.lineGroupId, classroomId: id } });
            return group.lineGroupId;
        });
        if (!result) return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        logAuditEvent({ actorUserId: session.user.id, action: "line.classroom.group.unbound", category: "line", targetType: "Classroom", targetId: id, metadata: { groupId } });
        let groupNotified = false;
        try {
            await pushLineText(result, `กลุ่ม LINE นี้ถูกยกเลิกการเชื่อมกับห้องเรียน “${classroom.name}” ใน TeachPlayEdu แล้ว\nคำสั่งจัดการห้องและการแจ้งเตือนงานในกลุ่มนี้จะหยุดทำงาน จนกว่าครูจะผูกกลุ่มกับห้องเรียนอีกครั้ง`);
            groupNotified = true;
        } catch {
            logAuditEvent({ actorUserId: session.user.id, action: "line.classroom.group.unbind_notice", category: "line", status: "error", targetType: "Classroom", targetId: id, metadata: { groupId } });
        }
        return NextResponse.json({ success: true, groupNotified });
    } catch {
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
