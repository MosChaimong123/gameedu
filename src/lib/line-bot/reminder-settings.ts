export type LineReminderType = "before_1d" | "due_today" | "overdue_1d" | "weekly_summary";

export type ClassroomLineReminderSettingSnapshot = {
    classroomId: string;
    enabled: boolean;
    beforeDeadline1d: boolean;
    dueToday: boolean;
    overdue1d: boolean;
    weeklySummary: boolean;
    quietHoursEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
};

export const DEFAULT_CLASSROOM_LINE_REMINDER_SETTING: ClassroomLineReminderSettingSnapshot = {
    classroomId: "",
    enabled: false,
    beforeDeadline1d: true,
    dueToday: true,
    overdue1d: true,
    weeklySummary: false,
    quietHoursEnabled: false,
    quietHoursStart: "21:00",
    quietHoursEnd: "07:00",
};

export function normalizeClassroomLineReminderSetting(
    classroomId: string,
    row?: Partial<ClassroomLineReminderSettingSnapshot> | null
): ClassroomLineReminderSettingSnapshot {
    return {
        classroomId,
        enabled: Boolean(row?.enabled ?? DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.enabled),
        beforeDeadline1d: Boolean(
            row?.beforeDeadline1d ?? DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.beforeDeadline1d
        ),
        dueToday: Boolean(row?.dueToday ?? DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.dueToday),
        overdue1d: Boolean(row?.overdue1d ?? DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.overdue1d),
        weeklySummary: Boolean(row?.weeklySummary ?? DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.weeklySummary),
        quietHoursEnabled: Boolean(row?.quietHoursEnabled ?? DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.quietHoursEnabled),
        quietHoursStart: normalizeClockTime(row?.quietHoursStart, DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.quietHoursStart),
        quietHoursEnd: normalizeClockTime(row?.quietHoursEnd, DEFAULT_CLASSROOM_LINE_REMINDER_SETTING.quietHoursEnd),
    };
}

function normalizeClockTime(value: unknown, fallback: string): string {
    return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

export function isWithinClassroomLineQuietHours(
    now: Date,
    setting: Pick<ClassroomLineReminderSettingSnapshot, "quietHoursEnabled" | "quietHoursStart" | "quietHoursEnd">
): boolean {
    if (!setting.quietHoursEnabled || setting.quietHoursStart === setting.quietHoursEnd) return false;

    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Bangkok",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(now);
    const part = (type: "hour" | "minute") => Number(parts.find((item) => item.type === type)?.value ?? 0);
    const currentMinutes = part("hour") * 60 + part("minute");
    const toMinutes = (clock: string) => {
        const [hour, minute] = clock.split(":").map(Number);
        return hour * 60 + minute;
    };
    const start = toMinutes(setting.quietHoursStart);
    const end = toMinutes(setting.quietHoursEnd);

    return start < end
        ? currentMinutes >= start && currentMinutes < end
        : currentMinutes >= start || currentMinutes < end;
}

export function isLineReminderTypeEnabled(
    setting: ClassroomLineReminderSettingSnapshot,
    reminderType: LineReminderType
): boolean {
    if (!setting.enabled) return false;
    if (reminderType === "before_1d") return setting.beforeDeadline1d;
    if (reminderType === "due_today") return setting.dueToday;
    if (reminderType === "overdue_1d") return setting.overdue1d;
    return setting.weeklySummary;
}
