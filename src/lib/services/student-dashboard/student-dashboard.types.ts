import type { CSSProperties } from "react";
import type { TeachingMediaReference } from "@/lib/teaching-media-reference";

export type ChecklistItem = string | { text: string; points?: number };

export interface AssignmentRecord {
    id: string;
    name: string;
    description?: string | null;
    visible?: boolean;
    type?: string;
    checklists?: ChecklistItem[];
    maxScore?: number;
    passScore?: number;
    deadline?: string | Date | null;
    timeLimitMinutes?: number | null;
    mediaReferences?: TeachingMediaReference[];
}

export interface SubmissionRecord {
    assignmentId: string;
    score: number;
    hasStudentSubmission?: boolean;
    teacherFeedback?: string | null;
    submittedAt?: Date | string;
    attemptStartedAt?: Date | string | null;
    quizCompletedAt?: Date | string | null;
}

export interface HistoryRecord {
    timestamp: string;
    value: number;
    reason: string;
}

export interface TeacherRecord {
    name?: string | null;
}

export interface ClassroomRecord {
    id: string;
    name: string;
    teacher: TeacherRecord;
    assignments?: AssignmentRecord[];
}

export interface DashboardStudent {
    id: string;
    classId: string;
    loginCode: string;
    name: string;
    nickname?: string | null;
    avatar?: string | null;
    userId?: string | null;
    behaviorPoints: number;
    streak: number;
    lastCheckIn: string | null;
}

export type StudentDashboardMode = "learn";

export type StudentDashboardTranslateFn = (
    key: string,
    params?: Record<string, string | number>
) => string;

export interface StudentDashboardViewModel {
    student: DashboardStudent;
    classroom: ClassroomRecord;
    history: HistoryRecord[];
    submissions: SubmissionRecord[];
    academicTotal: number;
    totalPositive: number;
    totalNegative: number;
    themeClass: string;
    themeStyle: CSSProperties;
    classIcon: string | null;
    isImageIcon: boolean;
}

export interface StudentDashboardClientProps extends StudentDashboardViewModel {
    currentUserId?: string;
    code: string;
    civilizationIdleEnabled?: boolean;
}
