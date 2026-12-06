import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createAppErrorResponse } from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { createClassroomJoinCode } from "@/lib/classroom-join-code";
import { logAuditEvent } from "@/lib/security/audit-log";

async function authorize(id: string) {
    const session = await auth();
    if (!session?.user?.id) return { error: createAppErrorResponse("AUTH_REQUIRED", "Authentication required", 401) };
    if (!isTeacherOrAdmin(session.user.role)) return { error: createAppErrorResponse("FORBIDDEN", "Forbidden", 403) };
    if (!/^[a-f\d]{24}$/i.test(id)) return { error: createAppErrorResponse("NOT_FOUND", "Classroom not found", 404) };
    const classroom = await db.classroom.findFirst({ where: { id, teacherId: session.user.id }, select: { id: true } });
    if (!classroom) return { error: createAppErrorResponse("NOT_FOUND", "Classroom not found", 404) };
    return { classroom, userId: session.user.id };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const access = await authorize(id);
    if (access.error) return access.error;
    const joinCode = await db.classroomJoinCode.findUnique({ where: { classId: id }, select: { code: true, disabledAt: true } });
    return NextResponse.json({ code: joinCode?.code ?? null, disabled: Boolean(joinCode?.disabledAt) });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const access = await authorize(id);
    if (access.error) return access.error;
    const body = await request.json().catch(() => null) as { action?: unknown } | null;
    const action = body?.action;
    if (action !== "create" && action !== "rotate" && action !== "disable" && action !== "enable") {
        return createAppErrorResponse("INVALID_PAYLOAD", "Invalid action", 400);
    }
    const current = await db.classroomJoinCode.findUnique({ where: { classId: id } });
    if (action === "disable" || action === "enable") {
        if (!current) return createAppErrorResponse("NOT_FOUND", "Join code not found", 404);
        const updated = await db.classroomJoinCode.update({
            where: { classId: id },
            data: { disabledAt: action === "disable" ? new Date() : null },
            select: { code: true, disabledAt: true },
        });
        logAuditEvent({ actorUserId: access.userId, action: `classroom.join_code.${action}`, category: "auth", status: "success", targetType: "classroom", targetId: id });
        return NextResponse.json({ code: updated.code, disabled: Boolean(updated.disabledAt) });
    }
    if (action === "create" && current) return NextResponse.json({ code: current.code, disabled: Boolean(current.disabledAt) });
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const code = createClassroomJoinCode();
            const updated = current
                ? await db.classroomJoinCode.update({ where: { classId: id }, data: { code, disabledAt: null, rotatedAt: new Date() } })
                : await db.classroomJoinCode.create({ data: { classId: id, code } });
            logAuditEvent({ actorUserId: access.userId, action: `classroom.join_code.${action}`, category: "auth", status: "success", targetType: "classroom", targetId: id });
            return NextResponse.json({ code: updated.code, disabled: false });
        } catch (error) {
            if (!(typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) throw error;
            if (!current) {
                const created = await db.classroomJoinCode.findUnique({ where: { classId: id }, select: { code: true, disabledAt: true } });
                if (created) return NextResponse.json({ code: created.code, disabled: Boolean(created.disabledAt) });
            }
        }
    }
    return createAppErrorResponse("INTERNAL_ERROR", "Could not create join code", 500);
}
