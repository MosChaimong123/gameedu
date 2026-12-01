import type { PrismaClient } from "@prisma/client";
import { FORBIDDEN_MESSAGE } from "@/lib/api-error";
import { db } from "@/lib/db";
import { parseAttendanceDate } from "./save-classroom-attendance";

export async function loadClassroomAttendanceDay(
    args: { classroomId: string; teacherId: string; date?: string },
    deps: { db: PrismaClient } = { db }
) {
    const attendanceDate = parseAttendanceDate(args.date);
    if (!attendanceDate) return { ok: false as const, status: 400 as const, message: "classroomAttendanceInvalidData" };
    const classroom = await deps.db.classroom.findUnique({
        where: { id: args.classroomId, teacherId: args.teacherId },
        select: { id: true },
    });
    if (!classroom) return { ok: false as const, status: 403 as const, message: FORBIDDEN_MESSAGE };

    const nextDate = new Date(attendanceDate.value);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    const storedRecords = await deps.db.attendanceRecord.findMany({
        where: {
            classId: args.classroomId,
            date: { gte: attendanceDate.value, lt: nextDate },
        },
        select: { studentId: true, status: true, note: true, date: true },
        orderBy: { date: "desc" },
    });
    const recordsByStudent = new Map<string, { studentId: string; status: string; note: string | null; date: Date }>();
    for (const record of storedRecords) {
        const current = recordsByStudent.get(record.studentId);
        const isCanonicalRecord = record.date.getTime() === attendanceDate.value.getTime();
        if (!current || isCanonicalRecord) recordsByStudent.set(record.studentId, record);
    }
    return {
        ok: true as const,
        date: attendanceDate.date,
        records: [...recordsByStudent.values()].map(({ studentId, status, note }) => ({ studentId, status, note })),
    };
}
