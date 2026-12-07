import type { Prisma } from "@prisma/client";

export const classroomDashboardSelect = {
    id: true,
    teacherId: true,
    teacher: {
        select: {
            name: true,
            role: true,
            plan: true,
            planStatus: true,
            planExpiry: true,
        },
    },
    name: true,
    emoji: true,
    image: true,
    theme: true,
    grade: true,
    customGradeName: true,
    roomNumber: true,
    subjectId: true,
    customSubjectName: true,
    academicConfig: true,
    quizReviewMode: true,
    createdAt: true,
    updatedAt: true,
    students: {
        orderBy: { name: "asc" },
        select: {
            id: true,
            name: true,
            nickname: true,
            avatar: true,
            attendance: true,
            behaviorPoints: true,
            order: true,
            classId: true,
            userId: true,
            user: {
                select: {
                    name: true,
                    email: true,
                },
            },
            loginCode: true,
            createdAt: true,
            updatedAt: true,
            submissions: {
                select: {
                    id: true,
                    assignmentId: true,
                    studentId: true,
                    score: true,
                    content: true,
                    cheatingLogs: true,
                    attemptStartedAt: true,
                    quizCompletedAt: true,
                    submittedAt: true,
                    createdAt: true,
                    updatedAt: true,
                },
            },
        },
    },
    skills: {
        select: {
            id: true,
            name: true,
            description: true,
            type: true,
            weight: true,
            icon: true,
            classId: true,
        },
    },
    assignments: {
        orderBy: { order: "asc" },
        select: {
            id: true,
            name: true,
            description: true,
            visible: true,
            type: true,
            checklists: true,
            gradingRubric: true,
            quizData: true,
            mediaReferences: true,
            maxScore: true,
            passScore: true,
            deadline: true,
            timeLimitMinutes: true,
            order: true,
            classId: true,
            quizSetId: true,
            quizReviewMode: true,
            createdAt: true,
            updatedAt: true,
        },
    },
    lineBotGroups: {
        where: { isActive: true },
        select: {
            id: true,
            lineGroupId: true,
            name: true,
            isActive: true,
            updatedAt: true,
        },
    },
    gradebookSheet: {
        select: {
            spreadsheetTitle: true,
            spreadsheetUrl: true,
            status: true,
            lastSyncedAt: true,
            updatedAt: true,
            connection: {
                select: {
                    status: true,
                    email: true,
                },
            },
        },
    },
} satisfies Prisma.ClassroomSelect;

type ClassroomDashboardBaseViewModel = Prisma.ClassroomGetPayload<{
    select: typeof classroomDashboardSelect;
}>;

export type ClassroomDashboardStudentLineLinkViewModel = {
    linked: boolean;
    linkedAt: Date | null;
    lineUserId: string | null;
    displayName: string | null;
};

export type ClassroomDashboardStudentViewModel =
    ClassroomDashboardBaseViewModel["students"][number] & {
        lineLink: ClassroomDashboardStudentLineLinkViewModel;
    };

export type ClassroomDashboardViewModel = Omit<ClassroomDashboardBaseViewModel, "students"> & {
    students: ClassroomDashboardStudentViewModel[];
};
