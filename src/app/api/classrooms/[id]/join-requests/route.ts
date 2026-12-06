import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createAppErrorResponse } from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { logAuditEvent } from "@/lib/security/audit-log";

async function teacherClassroom(id: string) {
    const session = await auth();
    if (!session?.user?.id) return { error: createAppErrorResponse("AUTH_REQUIRED", "Authentication required", 401) };
    if (!isTeacherOrAdmin(session.user.role)) return { error: createAppErrorResponse("FORBIDDEN", "Forbidden", 403) };
    if (!/^[a-f\d]{24}$/i.test(id)) return { error: createAppErrorResponse("NOT_FOUND", "Classroom not found", 404) };
    const classroom = await db.classroom.findFirst({ where: { id, teacherId: session.user.id }, select: { id: true } });
    if (!classroom) return { error: createAppErrorResponse("NOT_FOUND", "Classroom not found", 404) };
    return { userId: session.user.id };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const access = await teacherClassroom(id);
    if (access.error) return access.error;
    const requests = await db.classroomJoinRequest.findMany({
        where: { classId: id, status: "PENDING" },
        select: {
            id: true,
            createdAt: true,
            student: { select: { id: true, name: true, order: true } },
            user: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ requests });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const access = await teacherClassroom(id);
    if (access.error) return access.error;
    const body = await request.json().catch(() => null) as { requestId?: unknown; decision?: unknown } | null;
    if (typeof body?.requestId !== "string" || !/^[a-f\d]{24}$/i.test(body.requestId) || (body.decision !== "approve" && body.decision !== "reject")) {
        return createAppErrorResponse("INVALID_PAYLOAD", "Invalid review", 400);
    }
    try {
        const reviewed = await db.$transaction(async (tx) => {
            const entry = await tx.classroomJoinRequest.findFirst({
                where: { id: body.requestId as string, classId: id, status: "PENDING" },
                select: { id: true, studentId: true, userId: true },
            });
            if (!entry) return false;
            if (body.decision === "approve") {
                const alreadyLinked = await tx.student.findFirst({ where: { classId: id, userId: entry.userId }, select: { id: true } });
                if (alreadyLinked) return false;
                const claim = await tx.student.updateMany({
                    where: { id: entry.studentId, classId: id, OR: [{ userId: null }, { userId: { isSet: false } }] },
                    data: { userId: entry.userId },
                });
                if (claim.count !== 1) return false;
            }
            const updated = await tx.classroomJoinRequest.updateMany({
                where: { id: entry.id, status: "PENDING" },
                data: { status: body.decision === "approve" ? "APPROVED" : "REJECTED", reviewedAt: new Date() },
            });
            if (updated.count !== 1) throw new Error("join_request_conflict");
            return true;
        });
        if (!reviewed) return createAppErrorResponse("INVALID_PAYLOAD", "Request no longer available", 409);
        logAuditEvent({ actorUserId: access.userId, action: `classroom.join_request.${body.decision}`, category: "auth", status: "success", targetType: "classroomJoin", targetId: id });
        return NextResponse.json({ success: true });
    } catch {
        return createAppErrorResponse("INTERNAL_ERROR", "Could not review request", 500);
    }
}
