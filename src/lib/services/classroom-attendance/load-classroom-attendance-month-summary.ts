import type { PrismaClient } from "@prisma/client";
import { ATTENDANCE_STATUSES, emptyAttendanceSummary, isAttendanceStatus } from "@/lib/attendance-status";
import { FORBIDDEN_MESSAGE } from "@/lib/api-error";
import { db } from "@/lib/db";

const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const CLASSROOM_ATTENDANCE_INVALID_MONTH = "classroomAttendanceInvalidMonth";
export const CLASSROOM_ATTENDANCE_INVALID_RANGE = "classroomAttendanceInvalidRange";

export function parseAttendanceDateRange(from: string | undefined, to: string | undefined) {
    if (!from || !to || !DATE_PATTERN.test(from) || !DATE_PATTERN.test(to)) return null;
    const start = new Date(`${from}T00:00:00.000Z`);
    const inclusiveEnd = new Date(`${to}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(inclusiveEnd.getTime()) || start > inclusiveEnd) return null;
    const end = new Date(inclusiveEnd);
    end.setUTCDate(end.getUTCDate() + 1);
    const rangeDays = Math.ceil((end.getTime() - start.getTime()) / 86_400_000);
    if (rangeDays > 370) return null;
    return { from, to, start, end };
}

function deduplicateAttendanceRecords<T extends { studentId: string; status: string; date: Date }>(records: T[]) {
    const recordsByStudentDay = new Map<string, T>();
    for (const record of records) {
        const day = record.date.toISOString().slice(0, 10);
        const key = `${day}:${record.studentId}`;
        const current = recordsByStudentDay.get(key);
        const isCanonicalRecord = record.date.getUTCHours() === 0
            && record.date.getUTCMinutes() === 0
            && record.date.getUTCSeconds() === 0
            && record.date.getUTCMilliseconds() === 0;
        if (!current || isCanonicalRecord) recordsByStudentDay.set(key, record);
    }
    return [...recordsByStudentDay.values()];
}

export function parseAttendanceMonth(month: string | undefined) {
    const match = month?.trim().match(MONTH_PATTERN);
    if (!match) return null;
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (!Number.isInteger(year) || monthIndex < 0 || monthIndex > 11) return null;
    const start = new Date(Date.UTC(year, monthIndex, 1));
    const end = new Date(Date.UTC(year, monthIndex + 1, 1));
    return { month: `${match[1]}-${match[2]}`, start, end };
}

export async function loadClassroomAttendanceMonthSummary(
    args: { classroomId: string; teacherId: string; month?: string },
    deps: { db: PrismaClient } = { db }
) {
    const range = parseAttendanceMonth(args.month);
    if (!range) {
        return { ok: false as const, status: 400 as const, message: CLASSROOM_ATTENDANCE_INVALID_MONTH };
    }

    const classroom = await deps.db.classroom.findUnique({
        where: { id: args.classroomId, teacherId: args.teacherId },
        select: { id: true },
    });
    if (!classroom) return { ok: false as const, status: 403 as const, message: FORBIDDEN_MESSAGE };

    const storedRecords = await deps.db.attendanceRecord.findMany({
        where: {
            classId: args.classroomId,
            date: { gte: range.start, lt: range.end },
        },
        select: { studentId: true, status: true, note: true, date: true },
        orderBy: { date: "desc" },
    });

    const counts = emptyAttendanceSummary();
    const recordedDays = new Set<string>();
    for (const record of deduplicateAttendanceRecords(storedRecords)) {
        if (!isAttendanceStatus(record.status)) continue;
        counts[record.status] += 1;
        recordedDays.add(record.date.toISOString().slice(0, 10));
    }

    return {
        ok: true as const,
        month: range.month,
        recordedDays: recordedDays.size,
        recordCount: ATTENDANCE_STATUSES.reduce((total, status) => total + counts[status], 0),
        counts,
    };
}

export async function loadClassroomAttendanceTermSummary(
    args: { classroomId: string; teacherId: string; from?: string; to?: string },
    deps: { db: PrismaClient } = { db }
) {
    const range = parseAttendanceDateRange(args.from, args.to);
    if (!range) {
        return { ok: false as const, status: 400 as const, message: CLASSROOM_ATTENDANCE_INVALID_RANGE };
    }

    const classroom = await deps.db.classroom.findUnique({
        where: { id: args.classroomId, teacherId: args.teacherId },
        select: {
            id: true,
            students: {
                orderBy: { order: "asc" },
                select: { id: true, name: true, nickname: true, order: true },
            },
        },
    });
    if (!classroom) return { ok: false as const, status: 403 as const, message: FORBIDDEN_MESSAGE };

    const storedRecords = await deps.db.attendanceRecord.findMany({
        where: {
            classId: args.classroomId,
            date: { gte: range.start, lt: range.end },
        },
        select: { studentId: true, status: true, note: true, date: true },
        orderBy: { date: "asc" },
    });
    const records = deduplicateAttendanceRecords(storedRecords).filter((record) => isAttendanceStatus(record.status));
    const recordedDays = new Set(records.map((record) => record.date.toISOString().slice(0, 10)));
    const totalDays = recordedDays.size;
    const totals = emptyAttendanceSummary();
    const studentCounts = new Map<string, ReturnType<typeof emptyAttendanceSummary>>();
    const studentEntries = new Map<string, { date: string; status: string; note: string | null }[]>();
    for (const student of classroom.students) studentCounts.set(student.id, emptyAttendanceSummary());
    for (const record of records) {
        const status = record.status;
        if (!isAttendanceStatus(status)) continue;
        totals[status] += 1;
        const counts = studentCounts.get(record.studentId);
        if (counts) counts[status] += 1;
        const entries = studentEntries.get(record.studentId) ?? [];
        entries.push({
            date: record.date.toISOString().slice(0, 10),
            status,
            note: record.note ?? null,
        });
        studentEntries.set(record.studentId, entries);
    }

    const students = classroom.students.map((student) => {
        const counts = studentCounts.get(student.id) ?? emptyAttendanceSummary();
        const recordedCount = ATTENDANCE_STATUSES.reduce((sum, status) => sum + counts[status], 0);
        const attendedCount = counts.PRESENT + counts.LATE + counts.LEFT_EARLY;
        return {
            id: student.id,
            name: student.name,
            nickname: student.nickname,
            order: student.order,
            counts,
            recordedCount,
            unrecordedCount: Math.max(0, totalDays - recordedCount),
            attendancePercent: totalDays > 0 ? Math.round((attendedCount / totalDays) * 1000) / 10 : 0,
            entries: (studentEntries.get(student.id) ?? []).sort((left, right) => right.date.localeCompare(left.date)),
        };
    });
    const expectedRecords = totalDays * classroom.students.length;
    const attendedTotal = totals.PRESENT + totals.LATE + totals.LEFT_EARLY;

    return {
        ok: true as const,
        from: range.from,
        to: range.to,
        recordedDays: totalDays,
        recordCount: records.length,
        expectedRecordCount: expectedRecords,
        classAttendancePercent: expectedRecords > 0
            ? Math.round((attendedTotal / expectedRecords) * 1000) / 10
            : 0,
        belowThresholdCount: students.filter((student) => totalDays > 0 && student.attendancePercent < 80).length,
        totals,
        students,
    };
}
