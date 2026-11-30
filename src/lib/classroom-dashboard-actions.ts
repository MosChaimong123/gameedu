import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

async function extractDashboardActionError(response: Response, fallback: string) {
    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
        const body = (await response.json().catch(() => null)) as
            | {
                  error?: string | { code?: string; message?: string };
                  message?: string;
              }
            | null;

        if (body?.error && typeof body.error === "object" && typeof body.error.code === "string") {
            return `apiError_${body.error.code}`;
        }

        if (typeof body?.error === "string") {
            return body.error;
        }

        if (typeof body?.message === "string") {
            return body.message;
        }
    }

    const text = await response.text().catch(() => "");
    return text.trim() || fallback;
}

export type AwardBehaviorPointsInput =
    | {
        classroomId: string;
        skillId: string;
        studentId: string;
      }
    | {
        classroomId: string;
        skillId: string;
        studentIds: string[];
      };

export type AwardBehaviorPointsResult = {
    success: true;
    classroomId: string;
    skillWeight: number;
    updatedStudents: Array<{
        id: string;
        behaviorPoints: number;
        loginCode: string | null;
    }>;
};

export type SaveAttendanceInput = {
    classroomId: string;
    date: string;
    updates: Array<{
        studentId: string;
        status: string;
    }>;
};

export type SaveAttendanceResult = {
    success: true;
    classroomId: string;
    savedCount: number;
    date: string;
};

export type ResetClassroomPointsResult = {
    success: true;
    classroomId: string;
    studentsResetCount: number;
    activitiesDeletedCount: number;
};

export async function awardBehaviorPoints(
    input: AwardBehaviorPointsInput
): Promise<AwardBehaviorPointsResult> {
    const isBatch = "studentIds" in input;
    const endpoint = isBatch
        ? `/api/classrooms/${input.classroomId}/points/batch`
        : `/api/classrooms/${input.classroomId}/points`;

    const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "awardBehaviorFailDesc"));
    }

    return response.json() as Promise<AwardBehaviorPointsResult>;
}

export async function saveClassroomAttendance(
    input: SaveAttendanceInput
): Promise<SaveAttendanceResult> {
    const response = await fetch(`/api/classrooms/${input.classroomId}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: input.updates, date: input.date }),
    });

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "toastAttendanceSaveFailDesc"));
    }

    return response.json() as Promise<SaveAttendanceResult>;
}

export async function resetBehaviorPoints(
    classroomId: string
): Promise<ResetClassroomPointsResult> {
    const response = await fetch(`/api/classrooms/${classroomId}/points/reset`, {
        method: "POST",
    });

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "resetPointsFailDesc"));
    }

    return response.json() as Promise<ResetClassroomPointsResult>;
}

export async function fetchClassroomDashboard(
    classroomId: string
): Promise<ClassroomDashboardViewModel> {
    const response = await fetch(`/api/classrooms/${classroomId}`);

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "teacherCommandLoadError"));
    }

    return response.json() as Promise<ClassroomDashboardViewModel>;
}

export type SendAssignmentLineReminderResult = {
    success: boolean;
    lineGroupCount: number;
    sentCount: number;
    failedCount?: number;
    targetCount: number;
    reminderKey?: string;
};

export type SendClassroomLineReminderResult = {
    success: boolean;
    lineGroupCount: number;
    sentCount: number;
    failedCount?: number;
    assignmentCount: number;
    missingSubmissionSlots: number;
};

export type ResetStudentLineLinkResult = {
    success: boolean;
    studentId: string;
    accountLinksDeleted: number;
    groupBindingsDeleted: number;
};

export async function sendAssignmentLineReminder(input: {
    classroomId: string;
    assignmentId: string;
}): Promise<SendAssignmentLineReminderResult> {
    const response = await fetch(
        `/api/classrooms/${input.classroomId}/assignments/${input.assignmentId}/line-reminders`,
        { method: "POST" }
    );

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "assignmentReminderSendFailed"));
    }

    return response.json() as Promise<SendAssignmentLineReminderResult>;
}

export type AnnounceAssignmentLineKind = "assignment" | "result";

export type AnnounceAssignmentLineResult = {
    success: boolean;
    kind: AnnounceAssignmentLineKind;
    lineGroupCount: number;
    sentCount: number;
    failedCount?: number;
};

export async function announceAssignmentToLine(input: {
    classroomId: string;
    assignmentId: string;
    kind: AnnounceAssignmentLineKind;
}): Promise<AnnounceAssignmentLineResult> {
    const response = await fetch(
        `/api/classrooms/${input.classroomId}/assignments/${input.assignmentId}/line-announce`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: input.kind }),
        }
    );

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "assignmentReminderSendFailed"));
    }

    return response.json() as Promise<AnnounceAssignmentLineResult>;
}

export async function sendClassroomLineReminder(
    classroomId: string
): Promise<SendClassroomLineReminderResult> {
    const response = await fetch(`/api/classrooms/${classroomId}/line-reminders`, {
        method: "POST",
    });

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "assignmentReminderSendFailed"));
    }

    return response.json() as Promise<SendClassroomLineReminderResult>;
}

export async function resetStudentLineLink(input: {
    classroomId: string;
    studentId: string;
}): Promise<ResetStudentLineLinkResult> {
    const response = await fetch(
        `/api/classrooms/${input.classroomId}/students/${input.studentId}/line-link`,
        { method: "DELETE" }
    );

    if (!response.ok) {
        throw new Error(await extractDashboardActionError(response, "assignmentReminderSendFailed"));
    }

    return response.json() as Promise<ResetStudentLineLinkResult>;
}

export type TrackLineUpgradePromptSource =
    | "line_panel_blocked_card"
    | "line_auto_reminder_locked"
    | "line_export_submissions_locked"
    | "line_bulk_reminder_locked"
    | "line_assignment_send_locked";

export function trackLineUpgradePromptClick(input: {
    classroomId: string;
    source: TrackLineUpgradePromptSource;
}) {
    const endpoint = `/api/classrooms/${input.classroomId}/line-upgrade-click`;
    const payload = JSON.stringify({ source: input.source });

    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const body = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon(endpoint, body);
        return;
    }

    void fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
    }).catch(() => undefined);
}
