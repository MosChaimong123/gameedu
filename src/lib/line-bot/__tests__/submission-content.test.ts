import { describe, expect, it } from "vitest";
import {
    buildLineSubmissionContent,
    buildWebTextSubmissionContent,
    markLineAiPreliminaryReview,
    markLineSubmissionTeacherReview,
    parseLineTextSubmissionContent,
    parseStudentTextSubmissionContent,
} from "@/lib/line-bot/submission-content";

const baseContent = JSON.stringify({
    mode: "line_text",
    text: "คำตอบ revision 1",
    submittedVia: "line",
    aiPreliminaryGrading: { status: "graded", suggestedScore: 8, maxScore: 10, confidence: "high", feedback: "ดี" },
    aiPreliminaryReview: { status: "accepted", score: 8, reviewedAt: "2026-12-01T00:00:00Z" },
    teacherReview: { score: 8, reviewedAt: "2026-12-01T00:00:00Z", feedback: "ทำได้ดี" },
    submissionState: "submitted",
    revisions: [{ revision: 1, state: "submitted", submittedAt: "2026-12-01T00:00:00Z", actorLineUserId: "U1", linkedStudentId: "S1" }],
});

describe("LINE submission review metadata", () => {
    it("preserves teacher review and revision history when recording an AI decision", () => {
        const updated = markLineAiPreliminaryReview(baseContent, {
            status: "edited",
            score: 7,
            reviewedAt: "2026-12-02T00:00:00Z",
            feedback: "เพิ่มตัวอย่างประกอบ",
        });
        const parsed = parseLineTextSubmissionContent(updated);

        expect(parsed?.aiPreliminaryReview).toMatchObject({ status: "edited", score: 7, feedback: "เพิ่มตัวอย่างประกอบ" });
        expect(parsed?.teacherReview).toMatchObject({ score: 8, feedback: "ทำได้ดี" });
        expect(parsed?.revisions).toHaveLength(1);
    });

    it("keeps feedback with a teacher review and starts a new revision without stale review state", () => {
        const teacherReview = markLineSubmissionTeacherReview(baseContent, {
            score: 9,
            reviewedAt: "2026-12-03T00:00:00Z",
            feedback: "อธิบายชัดเจน",
        });
        expect(parseLineTextSubmissionContent(teacherReview)?.teacherReview?.feedback).toBe("อธิบายชัดเจน");

        const revised = buildLineSubmissionContent(
            "คำตอบ revision 2",
            { status: "graded", suggestedScore: 6, maxScore: 10, confidence: "medium", feedback: "ตรวจคำตอบใหม่" },
            { revision: 2, state: "needs_review", submittedAt: "2026-12-04T00:00:00Z", actorLineUserId: "U1", linkedStudentId: "S1" },
            teacherReview
        );
        const parsed = parseLineTextSubmissionContent(revised);

        expect(parsed?.text).toBe("คำตอบ revision 2");
        expect(parsed?.aiPreliminaryReview).toBeNull();
        expect(parsed?.teacherReview).toBeNull();
        expect(parsed?.revisions).toHaveLength(2);
    });

    it("tracks web submissions and preserves revisions for teacher review", () => {
        const first = buildWebTextSubmissionContent("คำตอบจากเว็บ", null, "2026-12-05T00:00:00Z");
        const second = buildWebTextSubmissionContent("แก้คำตอบ", first, "2026-12-06T00:00:00Z");
        const reviewed = parseStudentTextSubmissionContent(second);
        expect(reviewed).toMatchObject({ mode: "web_text", submittedVia: "web", text: "แก้คำตอบ", submissionState: "resubmitted" });
        expect(reviewed?.revisions?.map((item) => item.revision)).toEqual([1, 2]);
        expect(reviewed?.teacherReview).toBeNull();
    });

    it("keeps an existing plain text answer as a new revision", () => {
        const updated = buildWebTextSubmissionContent("new response", "legacy answer", "2026-12-06T00:00:00Z");
        expect(parseStudentTextSubmissionContent(updated)?.revisions?.at(-1)?.revision).toBe(2);
    });
});
