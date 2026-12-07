import { describe, expect, it } from "vitest";
import { buildReminderFlexBubble } from "@/lib/line-bot/reminder-flex";

function getText(value: unknown): string[] {
    if (!value || typeof value !== "object") return [];
    if (Array.isArray(value)) return value.flatMap(getText);
    const item = value as Record<string, unknown>;
    return [typeof item.text === "string" ? item.text : "", ...Object.values(item).flatMap(getText)];
}

describe("LINE reminder message privacy", () => {
    it("shows aggregate missing counts without student names", () => {
        const bubble = buildReminderFlexBubble({
            tone: "today",
            classroomName: "ม.1/1",
            assignmentName: "แบบฝึกหัด",
            deadline: new Date("2026-12-07T17:00:00.000Z"),
            missingSubmissions: 2,
            totalStudents: 30,
            checklistItems: [{ text: "ข้อ 1", submittedCount: 28, totalStudents: 30 }],
        });
        const text = getText(bubble).join(" ");

        expect(text).toContain("2 จาก 30 คน");
        expect(text).toContain("ส่งแล้ว 28/30 คน");
        expect(text).not.toContain("รายชื่อที่ยังไม่ส่ง");
        expect(text).not.toContain("ยังไม่เชื่อม LINE");
    });
});
