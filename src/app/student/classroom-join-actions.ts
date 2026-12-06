"use server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isClassroomJoinCode, normalizeClassroomJoinCode } from "@/lib/classroom-join-code";
import { consumeRateLimitWithStore, digestRateLimitIdentifier } from "@/lib/security/rate-limit";
import { logAuditEvent } from "@/lib/security/audit-log";

const unlinkedStudentFilter = {
    OR: [{ userId: null }, { userId: { isSet: false } }],
};

async function studentUser() {
    const session = await auth();
    if (!session?.user?.id || session.user.role !== "STUDENT") return null;
    const google = await db.account.findFirst({ where: { userId: session.user.id, provider: "google" }, select: { id: true } });
    return google ? session.user.id : null;
}

async function resolveCode(value: string, userId: string) {
    const code = normalizeClassroomJoinCode(value);
    const limit = await consumeRateLimitWithStore({
        bucket: "student:classroom-join",
        key: digestRateLimitIdentifier(userId),
        limit: 15,
        windowMs: 15 * 60_000,
    });
    if (!limit.allowed) return { error: "ลองใหม่ภายหลัง" } as const;
    if (!isClassroomJoinCode(code)) return { error: "รหัสห้องไม่ถูกต้องหรือใช้ไม่ได้" } as const;
    const credential = await db.classroomJoinCode.findUnique({
        where: { code },
        include: { classroom: { select: { id: true, name: true } } },
    });
    if (!credential || credential.disabledAt) return { error: "รหัสห้องไม่ถูกต้องหรือใช้ไม่ได้" } as const;
    return { credential } as const;
}

export async function lookupClassroomJoinCode(value: string) {
    const userId = await studentUser();
    if (!userId) return { error: "กรุณาเข้าสู่ระบบด้วยบัญชี Google ของนักเรียน" };
    const result = await resolveCode(value, userId);
    if ("error" in result) return { error: result.error };
    const classId = result.credential.classId;
    const students = await db.student.findMany({
        where: { classId, ...unlinkedStudentFilter },
        select: { id: true, name: true, order: true },
        orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    return { className: result.credential.classroom.name, students };
}

export async function requestClassroomJoin(value: string, studentId: string) {
    const userId = await studentUser();
    if (!userId) return { error: "กรุณาเข้าสู่ระบบด้วยบัญชี Google ของนักเรียน" };
    if (!/^[a-f\d]{24}$/i.test(studentId)) return { error: "เลือกรายชื่อให้ถูกต้อง" };
    const result = await resolveCode(value, userId);
    if ("error" in result) return { error: result.error };
    const classId = result.credential.classId;
    const linked = await db.student.findFirst({ where: { classId, userId }, select: { id: true } });
    if (linked) return { error: "บัญชีนี้เข้าห้องแล้ว" };
    const student = await db.student.findFirst({ where: { id: studentId, classId, ...unlinkedStudentFilter }, select: { id: true } });
    if (!student) return { error: "รายชื่อนี้ไม่พร้อมให้ขอเข้าห้อง" };
    const existing = await db.classroomJoinRequest.findUnique({ where: { classId_userId: { classId, userId } } });
    if (existing?.status === "PENDING") return { error: "มีคำขอรอครูยืนยันอยู่แล้ว" };
    if (existing?.status === "APPROVED") return { error: "บัญชีนี้เข้าห้องแล้ว" };
    if (existing) {
        const changed = await db.classroomJoinRequest.updateMany({
            where: { id: existing.id, classId, userId, status: { in: ["REJECTED", "CANCELLED"] } },
            data: { studentId, status: "PENDING", reviewedAt: null },
        });
        if (changed.count !== 1) return { error: "คำขอถูกเปลี่ยนแล้ว กรุณาลองใหม่" };
    } else {
        try {
            await db.classroomJoinRequest.create({ data: { classId, userId, studentId, status: "PENDING" } });
        } catch (error) {
            if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
                return { error: "มีคำขอรอครูยืนยันอยู่แล้ว" };
            }
            throw error;
        }
    }
    logAuditEvent({ actorUserId: userId, action: "classroom.join_request.created", category: "auth", status: "success", targetType: "classroom", targetId: classId });
    return { success: true, className: result.credential.classroom.name };
}

export async function cancelClassroomJoinRequest(requestId: string) {
    const userId = await studentUser();
    if (!userId) return { error: "กรุณาเข้าสู่ระบบด้วยบัญชี Google ของนักเรียน" };
    if (!/^[a-f\d]{24}$/i.test(requestId)) return { error: "ไม่พบคำขอ" };
    const result = await db.classroomJoinRequest.updateMany({
        where: { id: requestId, userId, status: "PENDING" },
        data: { status: "CANCELLED", reviewedAt: new Date() },
    });
    if (result.count !== 1) return { error: "คำขอนี้ไม่อยู่ระหว่างรอยืนยันแล้ว" };
    logAuditEvent({ actorUserId: userId, action: "classroom.join_request.cancelled", category: "auth", status: "success", targetType: "classroomJoinRequest", targetId: requestId });
    return { success: true };
}
