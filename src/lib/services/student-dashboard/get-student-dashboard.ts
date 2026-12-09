import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { getThemeBgStyle } from "@/lib/classroom-utils";
import { sumAcademicTotal } from "@/lib/academic-score";
import type {
    ClassroomRecord,
    DashboardStudent,
    HistoryRecord,
    StudentDashboardViewModel,
    SubmissionRecord,
} from "./student-dashboard.types";
import { getStudentLoginCodeVariants } from "@/lib/student-login-code";
import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";

type StudentSubmission = {
    assignmentId: string;
    score: number;
    submittedAt: Date | string;
    content?: string | null;
};

type ClassroomAssignment = {
    id: string;
    name: string;
    description?: string | null;
    visible?: boolean;
    type?: string | null;
    maxScore?: number | null;
    passScore?: number | null;
    deadline?: Date | null;
    checklists?: unknown;
    mediaReferences?: unknown;
};

type StudentHistory = {
    value: number;
    timestamp: Date | string;
    reason: string;
};

type StudentClassroomRecord = {
    id: string;
    name: string;
    image: string | null;
    emoji: string | null;
    theme: string | null;
    teacherId: string;
    assignments: ClassroomAssignment[];
};

export type StudentDashboardData = StudentDashboardViewModel;

type StudentDashboardDeps = {
    db: PrismaClient;
};

export async function getStudentDashboard(
    code: string,
    deps: StudentDashboardDeps = { db }
): Promise<StudentDashboardData | null> {
    const student = await deps.db.student.findFirst({
        where: {
            OR: getStudentLoginCodeVariants(code).map((candidate) => ({ loginCode: candidate })),
        },
        select: {
            id: true,
            classId: true,
            loginCode: true,
            name: true,
            nickname: true,
            avatar: true,
            userId: true,
            behaviorPoints: true,
            lastCheckIn: true,
            streak: true,
            classroom: {
                select: {
                    id: true,
                    name: true,
                    image: true,
                    emoji: true,
                    theme: true,
                    teacherId: true,
                    assignments: {
                        orderBy: { order: "asc" },
                        select: {
                            id: true,
                            name: true,
                            description: true,
                            type: true,
                            maxScore: true,
                            passScore: true,
                            deadline: true,
                            timeLimitMinutes: true,
                            checklists: true,
                            mediaReferences: true,
                            visible: true,
                        },
                    },
                },
            },
            history: {
                orderBy: { timestamp: "desc" },
                take: 30,
                select: {
                    value: true,
                    timestamp: true,
                    reason: true,
                },
            },
            submissions: {
                select: {
                    assignmentId: true,
                    score: true,
                    submittedAt: true,
                    attemptStartedAt: true,
                    quizCompletedAt: true,
                    content: true,
                },
            },
        },
    });

    if (!student) return null;

    const teacherUser = await deps.db.user.findUnique({
        where: { id: student.classroom.teacherId },
        select: { name: true },
    });

    const classroom = student.classroom as StudentClassroomRecord;
    const history = student.history as StudentHistory[];
    const submissions = student.submissions as StudentSubmission[];
    const academicTotal = sumAcademicTotal(classroom.assignments, submissions);
    const studentRecord = {
        id: student.id,
        classId: student.classId,
        loginCode: student.loginCode,
        name: student.name,
        nickname: student.nickname,
        avatar: student.avatar,
        userId: student.userId,
        behaviorPoints: student.behaviorPoints,
        streak: student.streak ?? 0,
        lastCheckIn: student.lastCheckIn instanceof Date
            ? student.lastCheckIn.toISOString()
            : student.lastCheckIn ?? null,
    } satisfies DashboardStudent;

    const theme = classroom.theme || "from-indigo-500 to-purple-600";
    const isCustomTheme = theme.startsWith("custom:");
    const themeStyle = isCustomTheme ? getThemeBgStyle(theme) : {};
    const themeClass = isCustomTheme ? "" : `bg-gradient-to-br ${theme}`;
    const classIcon = classroom.emoji;
    const isImageIcon = Boolean(classIcon?.startsWith("data:image") || classIcon?.startsWith("http"));

    const historyRecords: HistoryRecord[] = history.map((entry) => ({
        value: entry.value,
        reason: entry.reason,
        timestamp: entry.timestamp instanceof Date ? entry.timestamp.toISOString() : String(entry.timestamp),
    }));

    const classroomRecord = {
        ...classroom,
        teacher: { name: teacherUser?.name ?? null },
    } as ClassroomRecord;

    const totalPositive = history
        .filter((entry) => entry.value > 0)
        .reduce((sum, entry) => sum + entry.value, 0);
    const totalNegative = Math.abs(
        history
            .filter((entry) => entry.value < 0)
            .reduce((sum, entry) => sum + entry.value, 0)
    );


    return {
        student: studentRecord,
        classroom: classroomRecord,
        history: historyRecords,
        submissions: submissions.map((submission) => ({
            hasStudentSubmission: Boolean(parseStudentTextSubmissionContent(submission.content)),
            ...submission,
            teacherFeedback: parseStudentTextSubmissionContent(submission.content)?.teacherReview?.feedback ?? null,
        })) as SubmissionRecord[],
        academicTotal,
        totalPositive,
        totalNegative,
        themeClass,
        themeStyle,
        classIcon,
        isImageIcon,
    };
}
