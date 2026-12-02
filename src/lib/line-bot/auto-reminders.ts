import { db } from "@/lib/db";
import { pushLineFlex } from "@/lib/line-bot/client";
import { canUseLineFeature, type LinePlanTeacher } from "@/lib/line-bot/plan-access";
import { createMissingStudentNameResolver } from "@/lib/line-bot/missing-student-names";
import { buildReminderFlexBubble, type ReminderFlexTone, type ChecklistItemSummary } from "@/lib/line-bot/reminder-flex";
import {
    isLineReminderTypeEnabled,
    normalizeClassroomLineReminderSetting,
    type ClassroomLineReminderSettingSnapshot,
    type LineReminderType,
} from "@/lib/line-bot/reminder-settings";
import {
    bangkokDateKey,
    bangkokWeekKey,
    diffBangkokCalendarDays,
    isBangkokMonday,
} from "@/lib/line-bot/bangkok-date";
import {
    getDeliveryModel,
    dispatchLineReminder,
    type LineDispatchRunResult,
    type LineDispatchItemResult,
} from "@/lib/line-bot/delivery-contract";
import { logAuditEvent } from "@/lib/security/audit-log";
import {
    isLineClassroomInPilot,
    isLineReminderDeliveryEnabled,
} from "@/lib/line-bot/config";
import { parseClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

type ReminderSettingModel = {
    findMany(input: {
        where: { classroomId: { in: string[] } };
        select: {
            classroomId: true;
            enabled: true;
            beforeDeadline1d: true;
            dueToday: true;
            overdue1d: true;
            weeklySummary: true;
        };
    }): Promise<ClassroomLineReminderSettingSnapshot[]>;
};

type ReminderType = LineReminderType;

type ReminderCandidate = {
    lineBotGroupId: string;
    lineGroupId: string;
    classroomId: string;
    classroomName: string;
    assignmentId: string;
    assignmentName: string;
    deadline: Date;
    missingSubmissions: number;
    missingStudentList: Array<{ id: string; name: string }>;
    reminderType: ReminderType;
    reminderKey: string;
    checklistRawItems?: Array<{
        text: string;
        totalStudents: number;
        missingStudentList: Array<{ id: string; name: string }>;
    }>;
};

/** @deprecated Use LineDispatchRunResult for richer per-item data */
export type RunLineAutoRemindersResult = {
    scannedGroups: number;
    candidateCount: number;
    sentCount: number;
    skippedDuplicateCount: number;
    failedCount: number;
};

export async function runLineAutoReminders(
    input: { now?: Date } = {}
): Promise<LineDispatchRunResult> {
    const startedAt = new Date();
    const now = input.now ?? startedAt;
    if (!isLineReminderDeliveryEnabled()) {
        return {
            triggeredBy: "cron",
            startedAt: startedAt.toISOString(),
            completedAt: new Date().toISOString(),
            scannedGroups: 0,
            candidateCount: 0,
            sentCount: 0,
            skippedDuplicateCount: 0,
            failedCount: 0,
            items: [],
        };
    }

    const deliveryModel = getDeliveryModel();
    if (!deliveryModel) {
        throw new Error("lineAssignmentReminderDelivery Prisma model is not available. Run prisma generate/db push.");
    }

    const groups = await db.lineBotGroup.findMany({
        where: { isActive: true, classroomId: { not: null } },
        select: {
            id: true,
            lineGroupId: true,
            classroomId: true,
            classroom: {
                select: {
                    id: true,
                    name: true,
                    academicConfig: true,
                    teacher: {
                        select: { role: true, plan: true, planStatus: true, planExpiry: true },
                    },
                    students: { select: { id: true, name: true } },
                    assignments: {
                        where: { visible: true, deadline: { not: null } },
                        select: {
                            id: true,
                            name: true,
                            type: true,
                            checklists: true,
                            deadline: true,
                            submissions: { select: { studentId: true, score: true } },
                        },
                    },
                },
            },
        },
    });

    // Load reminder settings for all classrooms in one query
    const { getOptionalDbModel } = await import("@/lib/db");
    const settingModel = getOptionalDbModel<ReminderSettingModel>("classroomLineReminderSetting");
    const classroomIds = Array.from(new Set(groups.flatMap((g) => g.classroom?.id ?? [])));
    const settingRows =
        settingModel && classroomIds.length > 0
            ? await settingModel.findMany({
                  where: { classroomId: { in: classroomIds } },
                  select: {
                      classroomId: true,
                      enabled: true,
                      beforeDeadline1d: true,
                      dueToday: true,
                      overdue1d: true,
                      weeklySummary: true,
                  },
              })
            : [];
    const settingsByClassroomId = new Map(
        settingRows.map((row) => [row.classroomId, normalizeClassroomLineReminderSetting(row.classroomId, row)])
    );

    const candidates = groups.flatMap((group) =>
        buildCandidatesForGroup(group, now, settingsByClassroomId.get(group.classroom?.id ?? ""))
    );

    let sentCount = 0;
    let skippedDuplicateCount = 0;
    let failedCount = 0;
    const items: LineDispatchItemResult[] = [];

    // Reuse one name resolver per group+classroom so bindings are loaded once.
    const resolverCache = new Map<string, Awaited<ReturnType<typeof createMissingStudentNameResolver>>>();
    async function getResolverFor(candidate: ReminderCandidate) {
        const key = `${candidate.lineGroupId}:${candidate.classroomId}`;
        let resolver = resolverCache.get(key);
        if (!resolver) {
            resolver = await createMissingStudentNameResolver({
                lineGroupId: candidate.lineGroupId,
                classroomId: candidate.classroomId,
            });
            resolverCache.set(key, resolver);
        }
        return resolver;
    }

    for (const candidate of candidates) {
        const baseItem = {
            classroomId: candidate.classroomId,
            assignmentId: candidate.assignmentId,
            reminderType: candidate.reminderType,
            reminderKey: candidate.reminderKey,
        };

        const dispatched = await dispatchLineReminder({
            model: deliveryModel,
            delivery: {
                lineBotGroupId: candidate.lineBotGroupId,
                lineGroupId: candidate.lineGroupId,
                classroomId: candidate.classroomId,
                assignmentId: candidate.assignmentId,
                reminderKey: candidate.reminderKey,
                reminderType: candidate.reminderType,
                targetCount: candidate.missingSubmissions,
                triggeredBy: "cron",
            },
            now,
            send: async () => {
            const resolveMissingNames = await getResolverFor(candidate);
            const missingStudents = await resolveMissingNames(candidate.missingStudentList);

            let checklistItems: ChecklistItemSummary[] | undefined;
            if (candidate.checklistRawItems && candidate.checklistRawItems.length > 0) {
                checklistItems = await Promise.all(
                    candidate.checklistRawItems.map(async (item) => ({
                        text: item.text,
                        submittedCount: item.totalStudents - item.missingStudentList.length,
                        totalStudents: item.totalStudents,
                        missingStudents: await resolveMissingNames(item.missingStudentList),
                    }))
                );
            }

            const bubble = buildReminderFlexBubble({
                tone: TONE_BY_TYPE[candidate.reminderType],
                classroomName: candidate.classroomName,
                assignmentName: candidate.assignmentName,
                deadline: candidate.deadline,
                missingSubmissions: candidate.missingSubmissions,
                missingStudents,
                footerUrl: getAppUrl(),
                checklistItems,
            });
            await pushLineFlex(
                candidate.lineGroupId,
                `กริ่งเตือนงานค้าง: ${candidate.assignmentName} (ยังขาด ${candidate.missingSubmissions} คน)`,
                bubble
            );
            },
        });

        if (dispatched.status === "sent") {
            sentCount += 1;
            items.push({ ...baseItem, status: "sent" });
        } else if (dispatched.status === "duplicate") {
            skippedDuplicateCount += 1;
            items.push({ ...baseItem, status: "duplicate" });
        } else {
            failedCount += 1;
            items.push({
                ...baseItem,
                status: dispatched.status,
                errorCode: dispatched.errorCode,
                errorMessage: dispatched.message,
            });
            console.error("[line-auto-reminders] delivery failed", dispatched.message);
            logAuditEvent({
                action:
                    dispatched.status === "record_error"
                        ? "line.reminder.record_error"
                        : "line.reminder.push_failed",
                category: "line",
                status: "error",
                targetType: "LineAssignmentReminderDelivery",
                targetId: candidate.assignmentId,
                metadata: {
                    classroomId: candidate.classroomId,
                    lineGroupId: candidate.lineGroupId,
                    reminderType: candidate.reminderType,
                    reminderKey: candidate.reminderKey,
                    errorCode: dispatched.errorCode,
                    reason: dispatched.message,
                },
            });
        }
    }

    const completedAt = new Date();
    return {
        triggeredBy: "cron",
        startedAt: startedAt.toISOString(),
        completedAt: completedAt.toISOString(),
        scannedGroups: groups.length,
        candidateCount: candidates.length,
        sentCount,
        skippedDuplicateCount,
        failedCount,
        items,
    };
}

function buildCandidatesForGroup(
    group: {
        id: string;
        lineGroupId: string;
        classroomId: string | null;
        classroom: {
            id: string;
            name: string;
            academicConfig: unknown;
            teacher: LinePlanTeacher;
            students: Array<{ id: string; name: string }>;
            assignments: Array<{
                id: string;
                name: string;
                type: string;
                checklists: unknown;
                deadline: Date | null;
                submissions: Array<{ studentId: string; score: number }>;
            }>;
        } | null;
    },
    now: Date,
    setting?: ClassroomLineReminderSettingSnapshot
): ReminderCandidate[] {
    if (!group.classroomId || !group.classroom) return [];
    if (!isLineClassroomInPilot(group.classroom.id)) return [];
    if (!canUseLineFeature(group.classroom.teacher, "lineAutoReminders")) return [];

    const reminderSetting = normalizeClassroomLineReminderSetting(group.classroom.id, setting);
    if (!reminderSetting.enabled) return [];
    const academicConfig = parseClassroomAcademicConfig(group.classroom.academicConfig);
    const trackedAssignmentIds = new Set(
        group.classroom.academicConfig === undefined
            ? group.classroom.assignments.map((assignment) => assignment.id)
            : Object.keys(academicConfig.assignmentMappings)
    );

    const nowKey = bangkokDateKey(now);
    return group.classroom.assignments.flatMap((assignment) => {
        if (!trackedAssignmentIds.has(assignment.id)) return [];
        if (!assignment.deadline) return [];

        const submitted = new Set(assignment.submissions.map((s) => s.studentId));
        const missing = group.classroom!.students.filter((s) => !submitted.has(s.id));
        if (missing.length <= 0) return [];

        const reminderType = getReminderType(now, assignment.deadline, reminderSetting);
        if (!reminderType) return [];
        if (!isLineReminderTypeEnabled(reminderSetting, reminderType)) return [];

        const reminderKey =
            reminderType === "weekly_summary"
                ? `${reminderType}:${bangkokWeekKey(now)}`
                : `${reminderType}:${nowKey}`;

        let checklistRawItems: ReminderCandidate["checklistRawItems"];
        if (assignment.type === "checklist" && Array.isArray(assignment.checklists) && assignment.checklists.length > 0) {
            const rawItems = assignment.checklists as Array<string | { text: string; points?: number }>;
            const submissionMap = new Map(assignment.submissions.map((s) => [s.studentId, s.score]));
            const students = group.classroom!.students;
            checklistRawItems = rawItems.map((item, i) => {
                const text = typeof item === "string" ? item : item.text;
                const missingList = students.filter((student) => {
                    const score = submissionMap.get(student.id);
                    if (score === undefined) return true;
                    // Use unsigned right-shift for exact integer bit-check (safe up to 31 items).
                    // For larger indices fall back to float division which is exact up to bit 52.
                    const bit = i < 31 ? (Math.floor(score) >>> i) & 1 : Math.floor(score / Math.pow(2, i)) % 2;
                    return bit === 0;
                });
                return {
                    text,
                    totalStudents: students.length,
                    missingStudentList: missingList.map((s) => ({ id: s.id, name: s.name })),
                };
            });
        }

        return [
            {
                lineBotGroupId: group.id,
                lineGroupId: group.lineGroupId,
                classroomId: group.classroom!.id,
                classroomName: group.classroom!.name,
                assignmentId: assignment.id,
                assignmentName: assignment.name,
                deadline: assignment.deadline,
                missingSubmissions: missing.length,
                missingStudentList: missing.map((s) => ({ id: s.id, name: s.name })),
                reminderType,
                reminderKey,
                checklistRawItems,
            },
        ];
    });
}

function getReminderType(
    now: Date,
    deadline: Date,
    setting: ClassroomLineReminderSettingSnapshot
): ReminderType | null {
    const diffDays = diffBangkokCalendarDays(deadline, now);
    if (diffDays === 1) return "before_1d";
    if (diffDays === 0) return "due_today";
    if (diffDays === -1) return "overdue_1d";
    if (diffDays < -1 && setting.weeklySummary && isBangkokMonday(now)) return "weekly_summary";
    return null;
}

const TONE_BY_TYPE: Record<ReminderType, ReminderFlexTone> = {
    before_1d: "before",
    due_today: "today",
    overdue_1d: "overdue",
    weekly_summary: "overdue",
};

function getAppUrl(): string | undefined {
    return (
        process.env.NEXT_PUBLIC_APP_URL?.trim() ||
        process.env.APP_BASE_URL?.trim() ||
        process.env.LINE_BOT_CHAT_URL?.trim() ||
        undefined
    );
}
