import type { PrismaClient } from "@prisma/client";
import { isAttendanceStatus } from "@/lib/attendance-status";
import { db } from "@/lib/db";
import { FORBIDDEN_MESSAGE } from "@/lib/api-error";

export const CLASSROOM_ATTENDANCE_INVALID_DATA = "classroomAttendanceInvalidData";
export const CLASSROOM_ATTENDANCE_STUDENT_NOT_FOUND = "classroomAttendanceStudentNotFound";

type ClassroomAttendanceDeps = {
    db: PrismaClient;
};

export type AttendanceUpdateInput = {
    studentId: string;
    status: string;
    note?: string | null;
};

export type SaveClassroomAttendanceArgs = {
    classroomId: string;
    teacherId: string;
    updates: AttendanceUpdateInput[];
    date?: string;
};

export type SaveClassroomAttendanceResult =
    | { ok: false; status: 400 | 403 | 404; message: string }
    | {
        ok: true;
        classroomId: string;
        savedCount: number;
        date: string;
      };

const ATTENDANCE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function bangkokDateString(now = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now);
}

export function parseAttendanceDate(value: string | undefined, now = new Date()) {
    const date = value?.trim() || bangkokDateString(now);
    if (!ATTENDANCE_DATE_PATTERN.test(date)) return null;
    const parsed = new Date(`${date}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date
        ? null
        : { date, value: parsed };
}

export async function saveClassroomAttendance(
    args: SaveClassroomAttendanceArgs,
    deps: ClassroomAttendanceDeps = { db }
): Promise<SaveClassroomAttendanceResult> {
    if (!Array.isArray(args.updates)) {
        return { ok: false, status: 400, message: CLASSROOM_ATTENDANCE_INVALID_DATA };
    }

    const attendanceDate = parseAttendanceDate(args.date);
    if (!attendanceDate) {
        return { ok: false, status: 400, message: CLASSROOM_ATTENDANCE_INVALID_DATA };
    }

    if (args.updates.some((update) =>
        !isAttendanceStatus(update.status) ||
        (update.note !== undefined && update.note !== null && typeof update.note !== "string") ||
        (typeof update.note === "string" && update.note.trim().length > 500)
    )) {
        return { ok: false, status: 400, message: CLASSROOM_ATTENDANCE_INVALID_DATA };
    }

    const classroom = await deps.db.classroom.findUnique({
        where: {
            id: args.classroomId,
            teacherId: args.teacherId,
        },
        select: {
            id: true,
        },
    });

    if (!classroom) {
        return { ok: false, status: 403, message: FORBIDDEN_MESSAGE };
    }

    const students = await deps.db.student.findMany({
        where: {
            id: {
                in: args.updates.map((update) => update.studentId),
            },
        },
        select: {
            id: true,
            classId: true,
        },
    });

    if (
        students.length !== args.updates.length ||
        students.some((student) => student.classId !== args.classroomId)
    ) {
        return { ok: false, status: 404, message: CLASSROOM_ATTENDANCE_STUDENT_NOT_FOUND };
    }

    const updateCurrentStatus = attendanceDate.date === bangkokDateString();

    await deps.db.$transaction(
        args.updates.flatMap((update) => [
            ...(updateCurrentStatus ? [deps.db.student.update({
                where: { id: update.studentId },
                data: { attendance: update.status },
            })] : []),
            deps.db.attendanceRecord.upsert({
                where: {
                    date_studentId: {
                        date: attendanceDate.value,
                        studentId: update.studentId,
                    },
                },
                update: {
                    classId: args.classroomId,
                    status: update.status,
                    ...(update.note !== undefined ? { note: update.note?.trim() || null } : {}),
                },
                create: {
                    studentId: update.studentId,
                    classId: args.classroomId,
                    status: update.status,
                    note: update.note?.trim() || null,
                    date: attendanceDate.value,
                },
            }),
        ])
    );

    return {
        ok: true,
        classroomId: args.classroomId,
        savedCount: args.updates.length,
        date: attendanceDate.date,
    };
}
