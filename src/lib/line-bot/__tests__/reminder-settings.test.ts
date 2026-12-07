import { describe, expect, it } from "vitest";
import {
    isWithinClassroomLineQuietHours,
    normalizeClassroomLineReminderSetting,
} from "@/lib/line-bot/reminder-settings";

describe("LINE classroom reminder quiet hours", () => {
    const setting = {
        quietHoursEnabled: true,
        quietHoursStart: "21:00",
        quietHoursEnd: "07:00",
    } as const;

    it("supports a quiet window that crosses midnight in Bangkok time", () => {
        expect(isWithinClassroomLineQuietHours(new Date("2026-12-07T14:30:00.000Z"), setting)).toBe(true); // 21:30
        expect(isWithinClassroomLineQuietHours(new Date("2026-12-07T23:30:00.000Z"), setting)).toBe(true); // 06:30
        expect(isWithinClassroomLineQuietHours(new Date("2026-12-07T04:00:00.000Z"), setting)).toBe(false); // 11:00
    });

    it("keeps quiet hours disabled for existing classrooms and normalizes invalid times", () => {
        const normalized = normalizeClassroomLineReminderSetting("class-1", {
            quietHoursStart: "25:61",
        });
        expect(normalized.quietHoursEnabled).toBe(false);
        expect(normalized.quietHoursStart).toBe("21:00");
        expect(isWithinClassroomLineQuietHours(new Date("2026-12-07T14:30:00.000Z"), normalized)).toBe(false);
    });
});
