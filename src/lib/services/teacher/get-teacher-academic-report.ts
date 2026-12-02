import type { PrismaClient } from "@prisma/client";

import { checklistCheckedScore } from "@/lib/academic-score";
import { dbAssignmentTypeToFormType } from "@/lib/assignment-type";
import { isAttendanceStatus } from "@/lib/attendance-status";
import { getCanonicalSubjectById } from "@/lib/curriculum/subject-catalog";
import { db } from "@/lib/db";
import { buildClassroomAcademicAnalytics } from "@/lib/services/classroom-analytics/build-academic-analytics";
import {
    FIXED_CLASSROOM_TERMS,
    parseClassroomAcademicConfig,
} from "@/lib/services/classroom-settings/academic-config";

export const REPORT_ATTENDANCE_THRESHOLD = 80;

export type TeacherAcademicReportFilters = {
    subjectId?: string;
    grade?: string;
    academicYear?: string;
    termId?: "term-1" | "term-2";
    classroomId?: string;
};

export type TeacherAcademicReportStudent = {
    id: string;
    name: string;
    nickname: string | null;
    order: number;
    classroomId: string;
    classroomName: string;
    score: number | null;
    missingAssignments: number;
    attendancePercent: number | null;
    absentCount: number;
    reasons: Array<"low_score" | "missing_work" | "low_attendance">;
};

export type TeacherAcademicReportPayload = {
    filters: {
        subjectId: string;
        grade: string;
        academicYear: string;
        termId: "term-1" | "term-2";
        classroomId: string;
    };
    options: {
        subjects: Array<{ id: string; labelTh: string; labelEn: string }>;
        grades: string[];
        academicYears: string[];
        classrooms: Array<{ id: string; name: string }>;
        terms: Array<{ id: "term-1" | "term-2"; name: string }>;
    };
    summary: {
        classroomCount: number;
        studentCount: number;
        averageScore: number | null;
        highestScore: number | null;
        lowestScore: number | null;
        submissionRate: number;
        attendanceRate: number | null;
        attentionCount: number;
        trackedAssignmentCount: number;
    };
    scoreExtremes: {
        highest: TeacherAcademicReportStudent[];
        lowest: TeacherAcademicReportStudent[];
    };
    classrooms: Array<{
        id: string;
        name: string;
        grade: string | null;
        subjectId: string | null;
        subjectLabelTh: string | null;
        studentCount: number;
        averageScore: number | null;
        highestScore: number | null;
        lowestScore: number | null;
        submissionRate: number;
        attendanceRate: number | null;
        attentionCount: number;
        trackedAssignmentCount: number;
        highestStudents: TeacherAcademicReportStudent[];
        lowestStudents: TeacherAcademicReportStudent[];
    }>;
    assignments: Array<{
        key: string;
        name: string;
        classroomCount: number;
        averagePercent: number | null;
        submittedCount: number;
        expectedCount: number;
        missingCount: number;
        submissionRate: number;
    }>;
    studentsNeedingAttention: TeacherAcademicReportStudent[];
    attendanceRange: { from: string; to: string } | null;
};

type ReportClassroom = Awaited<ReturnType<typeof loadTeacherClassrooms>>[number];

function round1(value: number) {
    return Math.round(value * 10) / 10;
}

function scoreAverage(scores: number[]) {
    return scores.length > 0 ? round1(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null;
}

function scoreExtremes(students: TeacherAcademicReportStudent[]) {
    const scored = students.filter(
        (student): student is TeacherAcademicReportStudent & { score: number } => student.score !== null
    );
    if (scored.length === 0) return { highest: [], lowest: [] };
    const highestScore = Math.max(...scored.map((student) => student.score));
    const lowestScore = Math.min(...scored.map((student) => student.score));
    return {
        highest: scored.filter((student) => student.score === highestScore),
        lowest: scored.filter((student) => student.score === lowestScore),
    };
}

export function resolveAcademicTermDateRange(academicYear: string, termId: "term-1" | "term-2") {
    const parsedYear = Number.parseInt(academicYear.trim(), 10);
    if (!Number.isInteger(parsedYear)) return null;
    const gregorianYear = parsedYear >= 2400 ? parsedYear - 543 : parsedYear;
    if (gregorianYear < 2000 || gregorianYear > 2200) return null;
    const start = termId === "term-1"
        ? new Date(Date.UTC(gregorianYear, 4, 1))
        : new Date(Date.UTC(gregorianYear, 10, 1));
    const end = termId === "term-1"
        ? new Date(Date.UTC(gregorianYear, 10, 1))
        : new Date(Date.UTC(gregorianYear + 1, 4, 1));
    return {
        start,
        end,
        from: start.toISOString().slice(0, 10),
        to: new Date(end.getTime() - 86_400_000).toISOString().slice(0, 10),
    };
}

async function loadTeacherClassrooms(teacherId: string, database: PrismaClient) {
    return database.classroom.findMany({
        where: { teacherId },
        orderBy: { name: "asc" },
        select: {
            id: true,
            name: true,
            grade: true,
            customGradeName: true,
            subjectId: true,
            customSubjectName: true,
            academicConfig: true,
            assignments: {
                where: { visible: { not: false } },
                orderBy: { order: "asc" },
                select: {
                    id: true,
                    name: true,
                    type: true,
                    maxScore: true,
                    passScore: true,
                    deadline: true,
                    checklists: true,
                },
            },
            students: {
                orderBy: { order: "asc" },
                select: {
                    id: true,
                    name: true,
                    nickname: true,
                    order: true,
                    submissions: { select: { assignmentId: true, score: true } },
                },
            },
        },
    });
}

function subjectOptionForClassroom(classroom: { subjectId: string | null; customSubjectName: string | null }) {
    if (classroom.subjectId) {
        const subject = getCanonicalSubjectById(classroom.subjectId as never);
        return { id: classroom.subjectId, labelTh: subject?.displayNameTh ?? classroom.subjectId, labelEn: subject?.displayNameEn ?? classroom.subjectId };
    }
    const custom = classroom.customSubjectName?.trim();
    if (!custom) return null;
    const key = `custom:${custom.toLocaleLowerCase("th-TH").replace(/\s+/g, " ")}`;
    return { id: key, labelTh: custom, labelEn: custom };
}

function trackedAssignmentIds(classroom: ReportClassroom, termId: "term-1" | "term-2") {
    const config = parseClassroomAcademicConfig(classroom.academicConfig);
    return new Set(
        Object.entries(config.assignmentMappings)
            .filter(([, mapping]) => mapping.termId === termId)
            .map(([assignmentId]) => assignmentId)
    );
}

function normalizedAssignmentPercent(
    assignment: ReportClassroom["assignments"][number],
    rawScore: number
) {
    const score = dbAssignmentTypeToFormType(assignment.type) === "checklist"
        ? checklistCheckedScore(rawScore, assignment.checklists as never)
        : rawScore;
    return assignment.maxScore > 0 ? Math.max(0, Math.min(100, (score / assignment.maxScore) * 100)) : null;
}

export async function getTeacherAcademicReport(
    teacherId: string,
    requested: TeacherAcademicReportFilters = {},
    deps: { db: PrismaClient } = { db }
): Promise<TeacherAcademicReportPayload> {
    const allClassrooms = await loadTeacherClassrooms(teacherId, deps.db);
    const configs = new Map(allClassrooms.map((classroom) => [classroom.id, parseClassroomAcademicConfig(classroom.academicConfig)]));

    const subjects = [...new Map(allClassrooms.map(subjectOptionForClassroom).filter((value): value is NonNullable<typeof value> => Boolean(value)).map((option) => [option.id, option])).values()]
        .sort((left, right) => left.labelTh.localeCompare(right.labelTh, "th"));
    const grades = [...new Set(allClassrooms.map((classroom) => classroom.customGradeName || classroom.grade).filter((value): value is string => Boolean(value)))].sort();
    const academicYears = [...new Set([...configs.values()].map((config) => config.academicYear).filter(Boolean))].sort().reverse();

    const subjectId = requested.subjectId && subjects.some((option) => option.id === requested.subjectId)
        ? requested.subjectId
        : "";
    const grade = requested.grade && grades.includes(requested.grade) ? requested.grade : "";
    const academicYear = requested.academicYear && academicYears.includes(requested.academicYear)
        ? requested.academicYear
        : academicYears[0] ?? "";
    const termId = requested.termId === "term-2" ? "term-2" : "term-1";

    const eligibleClassrooms = allClassrooms.filter((classroom) => {
        const config = configs.get(classroom.id)!;
        if (subjectId && subjectOptionForClassroom(classroom)?.id !== subjectId) return false;
        if (grade && (classroom.customGradeName || classroom.grade) !== grade) return false;
        if (academicYear && config.academicYear !== academicYear) return false;
        return true;
    });
    const classroomId = requested.classroomId && eligibleClassrooms.some((classroom) => classroom.id === requested.classroomId)
        ? requested.classroomId
        : "";
    const selectedClassrooms = classroomId
        ? eligibleClassrooms.filter((classroom) => classroom.id === classroomId)
        : eligibleClassrooms;

    const range = academicYear ? resolveAcademicTermDateRange(academicYear, termId) : null;
    const attendanceRecords = selectedClassrooms.length > 0 && range
        ? await deps.db.attendanceRecord.findMany({
            where: {
                classId: { in: selectedClassrooms.map((classroom) => classroom.id) },
                date: { gte: range.start, lt: range.end },
            },
            select: { classId: true, studentId: true, date: true, status: true },
        })
        : [];

    const assignmentGroups = new Map<string, {
        name: string;
        classroomIds: Set<string>;
        percents: number[];
        submittedCount: number;
        expectedCount: number;
    }>();
    const allStudents: TeacherAcademicReportStudent[] = [];
    let totalSubmitted = 0;
    let totalExpected = 0;
    let totalAttended = 0;
    let totalAttendanceExpected = 0;
    let totalTrackedAssignments = 0;

    const classroomRows = selectedClassrooms.map((classroom) => {
        const baseConfig = configs.get(classroom.id)!;
        const config = { ...baseConfig, activeTermId: termId };
        const trackedIds = trackedAssignmentIds(classroom, termId);
        const trackedAssignments = classroom.assignments.filter((assignment) => trackedIds.has(assignment.id));
        const analytics = buildClassroomAcademicAnalytics({
            assignments: classroom.assignments,
            students: classroom.students,
            pendingReviewCount: 0,
            config,
        });
        const gradeByStudent = new Map(analytics.gradePreview.students.map((student) => [student.id, student]));
        const academicByStudent = new Map(analytics.academicStudentStats.map((student) => [student.id, student]));
        const classAttendanceRecords = attendanceRecords.filter((record) => record.classId === classroom.id && isAttendanceStatus(record.status));
        const recordedDays = new Set(classAttendanceRecords.map((record) => record.date.toISOString().slice(0, 10)));
        const attendanceByStudent = new Map<string, { attended: number; absent: number }>();
        for (const record of classAttendanceRecords) {
            const current = attendanceByStudent.get(record.studentId) ?? { attended: 0, absent: 0 };
            if (record.status === "PRESENT" || record.status === "LATE" || record.status === "LEFT_EARLY") current.attended += 1;
            if (record.status === "ABSENT") current.absent += 1;
            attendanceByStudent.set(record.studentId, current);
        }
        const passingThreshold = Math.min(...config.gradeBands.map((band) => band.minPercent).filter((value) => value > 0));
        const classStudents = classroom.students.map((student) => {
            const gradeStudent = gradeByStudent.get(student.id);
            const academicStudent = academicByStudent.get(student.id);
            const attendance = attendanceByStudent.get(student.id) ?? { attended: 0, absent: 0 };
            const attendancePercent = recordedDays.size > 0 ? round1((attendance.attended / recordedDays.size) * 100) : null;
            const score = gradeStudent?.weightedPercent ?? null;
            const missingAssignments = gradeStudent?.missingMappedCount ?? academicStudent?.missingCount ?? 0;
            const reasons: TeacherAcademicReportStudent["reasons"] = [];
            if (score !== null && Number.isFinite(passingThreshold) && score < passingThreshold) reasons.push("low_score");
            if (missingAssignments > 0) reasons.push("missing_work");
            if (attendancePercent !== null && attendancePercent < REPORT_ATTENDANCE_THRESHOLD) reasons.push("low_attendance");
            return {
                id: student.id,
                name: student.name,
                nickname: student.nickname,
                order: student.order,
                classroomId: classroom.id,
                classroomName: classroom.name,
                score,
                missingAssignments,
                attendancePercent,
                absentCount: attendance.absent,
                reasons,
            } satisfies TeacherAcademicReportStudent;
        });
        allStudents.push(...classStudents);
        const scores = classStudents.flatMap((student) => student.score === null ? [] : [student.score]);
        const extremes = scoreExtremes(classStudents);
        const submitted = analytics.academicStudentStats.reduce((sum, student) => sum + student.submittedCount, 0);
        const expected = trackedAssignments.length * classroom.students.length;
        totalSubmitted += submitted;
        totalExpected += expected;
        totalTrackedAssignments += trackedAssignments.length;
        totalAttended += classAttendanceRecords.filter((record) => record.status === "PRESENT" || record.status === "LATE" || record.status === "LEFT_EARLY").length;
        totalAttendanceExpected += recordedDays.size * classroom.students.length;

        for (const assignment of trackedAssignments) {
            const key = assignment.name.trim().toLocaleLowerCase("th-TH");
            const group = assignmentGroups.get(key) ?? {
                name: assignment.name,
                classroomIds: new Set<string>(),
                percents: [],
                submittedCount: 0,
                expectedCount: 0,
            };
            group.classroomIds.add(classroom.id);
            group.expectedCount += classroom.students.length;
            for (const student of classroom.students) {
                const submission = student.submissions.find((entry) => entry.assignmentId === assignment.id);
                if (!submission) continue;
                group.submittedCount += 1;
                const percent = normalizedAssignmentPercent(assignment, submission.score);
                if (percent !== null) group.percents.push(percent);
            }
            assignmentGroups.set(key, group);
        }

        const subject = subjectOptionForClassroom(classroom);
        return {
            id: classroom.id,
            name: classroom.name,
            grade: classroom.customGradeName || classroom.grade,
            subjectId: subject?.id ?? null,
            subjectLabelTh: subject?.labelTh ?? null,
            studentCount: classroom.students.length,
            averageScore: scoreAverage(scores),
            highestScore: scores.length > 0 ? Math.max(...scores) : null,
            lowestScore: scores.length > 0 ? Math.min(...scores) : null,
            submissionRate: expected > 0 ? Math.round((submitted / expected) * 100) : 0,
            attendanceRate: recordedDays.size > 0 && classroom.students.length > 0
                ? round1((classAttendanceRecords.filter((record) => record.status === "PRESENT" || record.status === "LATE" || record.status === "LEFT_EARLY").length / (recordedDays.size * classroom.students.length)) * 100)
                : null,
            attentionCount: classStudents.filter((student) => student.reasons.length > 0).length,
            trackedAssignmentCount: trackedAssignments.length,
            highestStudents: extremes.highest,
            lowestStudents: extremes.lowest,
        };
    });

    const allScores = allStudents.flatMap((student) => student.score === null ? [] : [student.score]);
    const overallExtremes = scoreExtremes(allStudents);
    const assignments = [...assignmentGroups.entries()].map(([key, group]) => ({
        key,
        name: group.name,
        classroomCount: group.classroomIds.size,
        averagePercent: scoreAverage(group.percents),
        submittedCount: group.submittedCount,
        expectedCount: group.expectedCount,
        missingCount: Math.max(0, group.expectedCount - group.submittedCount),
        submissionRate: group.expectedCount > 0 ? Math.round((group.submittedCount / group.expectedCount) * 100) : 0,
    })).sort((left, right) => left.name.localeCompare(right.name, "th"));

    return {
        filters: { subjectId, grade, academicYear, termId, classroomId },
        options: {
            subjects,
            grades,
            academicYears,
            classrooms: eligibleClassrooms.map((classroom) => ({ id: classroom.id, name: classroom.name })),
            terms: FIXED_CLASSROOM_TERMS.map((term) => ({ ...term })),
        },
        summary: {
            classroomCount: classroomRows.length,
            studentCount: allStudents.length,
            averageScore: scoreAverage(allScores),
            highestScore: allScores.length > 0 ? Math.max(...allScores) : null,
            lowestScore: allScores.length > 0 ? Math.min(...allScores) : null,
            submissionRate: totalExpected > 0 ? Math.round((totalSubmitted / totalExpected) * 100) : 0,
            attendanceRate: totalAttendanceExpected > 0 ? round1((totalAttended / totalAttendanceExpected) * 100) : null,
            attentionCount: allStudents.filter((student) => student.reasons.length > 0).length,
            trackedAssignmentCount: totalTrackedAssignments,
        },
        scoreExtremes: overallExtremes,
        classrooms: classroomRows,
        assignments,
        studentsNeedingAttention: allStudents
            .filter((student) => student.reasons.length > 0)
            .sort((left, right) => (left.score ?? 101) - (right.score ?? 101) || right.missingAssignments - left.missingAssignments),
        attendanceRange: range ? { from: range.from, to: range.to } : null,
    };
}
