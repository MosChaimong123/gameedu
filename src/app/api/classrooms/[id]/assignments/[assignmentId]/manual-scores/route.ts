import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/auth";
import { parseAndValidateManualScore } from "@/lib/validate-manual-assignment-score";
import {
    markLineAiPreliminaryReview,
    markStudentTextSubmissionTeacherReview,
    parseStudentTextSubmissionContent,
} from "@/lib/line-bot/submission-content";
import { logAuditEvent } from "@/lib/security/audit-log";
import {
    AUTH_REQUIRED_MESSAGE,
    FORBIDDEN_MESSAGE,
    INTERNAL_ERROR_MESSAGE,
    NOT_FOUND_MESSAGE,
    createAppErrorResponse,
} from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { parseGradingRubric } from "@/lib/grading-rubric";

/** Teachers may still record/edit manual scores after the deadline (class policy); student quiz submission enforces its own rules. */

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string; assignmentId: string }> }
) {
    const { id, assignmentId } = await params;
    const session = await auth();

    if (!session || !session.user) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }

    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }

    try {
        const body = await req.json() as {
            studentId?: unknown;
            score?: unknown;
            lineAiReviewAction?: unknown;
            feedback?: unknown;
            aiReviewCriteria?: unknown;
        };
        const { studentId, score } = body;
        const lineAiReviewAction = parseLineAiReviewAction(body.lineAiReviewAction);
        if (body.feedback !== undefined && (typeof body.feedback !== "string" || body.feedback.length > 600)) {
            return createAppErrorResponse("INVALID_PAYLOAD", "Feedback must be 600 characters or fewer", 400);
        }
        const feedback = typeof body.feedback === "string" ? body.feedback.trim().slice(0, 600) : undefined;

        if (!studentId || typeof studentId !== "string") {
            return createAppErrorResponse("INVALID_PAYLOAD", "Missing studentId", 400);
        }

        const assignment = await db.assignment.findUnique({
            where: {
                id: assignmentId,
                classId: id,
                classroom: {
                    teacherId: session.user.id
                }
            }
        });

        if (!assignment) {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }

        const validated = parseAndValidateManualScore(
            assignment.type,
            assignment.maxScore,
            assignment.checklists,
            score
        );
        if (!validated.ok) {
            return createAppErrorResponse("INVALID_PAYLOAD", validated.message, 400);
        }

        const student = await db.student.findUnique({
            where: { id: studentId },
            select: { id: true, classId: true },
        });

        if (!student || student.classId !== id) {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }

        const existingSubmission = await db.assignmentSubmission.findUnique({
            where: {
                studentId_assignmentId: {
                    studentId,
                    assignmentId
                }
            },
            select: {
                id: true,
                content: true,
                score: true,
                gradingRubricSnapshot: true,
            },
        });
        const previousTeacherScore =
            parseLineAiReviewPreviousScore(existingSubmission?.content) ?? existingSubmission?.score ?? validated.score;
        const previousReview = parseStudentTextSubmissionContent(existingSubmission?.content);
        const teacherFeedback = feedback ?? previousReview?.teacherReview?.feedback;
        const previousAiFeedback = previousReview?.aiPreliminaryReview?.feedback;
        const finalScore = lineAiReviewAction === "rejected" ? previousTeacherScore : validated.score;
        let reviewedCriteria: Array<{ title: string; score: number; maxScore: number }> | undefined;
        if (body.aiReviewCriteria !== undefined) {
            const rubric = parseGradingRubric(existingSubmission?.gradingRubricSnapshot ?? assignment.gradingRubric, assignment.maxScore);
            if (!rubric || !Array.isArray(body.aiReviewCriteria) || body.aiReviewCriteria.length !== rubric.criteria.length) {
                return createAppErrorResponse("INVALID_PAYLOAD", "คะแนนรายเกณฑ์ไม่ตรงกับ rubric", 400);
            }
            const raw = body.aiReviewCriteria as unknown[];
            const normalized: Array<{ title: string; score: number; maxScore: number }> = [];
            for (const [index, criterion] of rubric.criteria.entries()) {
                const item = raw[index];
                if (!item || typeof item !== "object") return createAppErrorResponse("INVALID_PAYLOAD", "คะแนนรายเกณฑ์ไม่ถูกต้อง", 400);
                const value = item as Record<string, unknown>;
                if (value.title !== criterion.title || value.maxScore !== criterion.points || typeof value.score !== "number" || !Number.isFinite(value.score) || Math.abs(Math.round(value.score * (rubric.aiSettings?.allowDecimal ? 100 : 1)) - value.score * (rubric.aiSettings?.allowDecimal ? 100 : 1)) > 1e-6 || value.score < 0 || value.score > criterion.points) {
                    return createAppErrorResponse("INVALID_PAYLOAD", "คะแนนรายเกณฑ์ไม่ถูกต้อง", 400);
                }
                normalized.push({ title: criterion.title, score: value.score, maxScore: criterion.points });
            }
            reviewedCriteria = normalized;
            if (reviewedCriteria.reduce((sum, item) => sum + item.score, 0) !== finalScore) {
                return createAppErrorResponse("INVALID_PAYLOAD", "ผลรวมคะแนนรายเกณฑ์ต้องเท่ากับคะแนนที่ยืนยัน", 400);
            }
        }
        const teacherReviewedLineContent = markStudentTextSubmissionTeacherReview(existingSubmission?.content, {
            score: finalScore,
            reviewedAt: new Date().toISOString(),
            reviewedBy: session.user.id,
            ...(teacherFeedback !== undefined ? { feedback: teacherFeedback } : {}),
        });
        const reviewedLineContent = lineAiReviewAction
            ? markLineAiPreliminaryReview(teacherReviewedLineContent ?? existingSubmission?.content, {
                status: lineAiReviewAction,
                score: lineAiReviewAction === "rejected" ? null : finalScore,
                previousScore: previousTeacherScore,
                reviewedAt: new Date().toISOString(),
                reviewedBy: session.user.id,
                ...(feedback !== undefined || previousAiFeedback !== undefined
                    ? { feedback: feedback ?? previousAiFeedback }
                    : {}),
                ...(reviewedCriteria ? { criteria: reviewedCriteria } : {}),
            })
            : null;

        if (lineAiReviewAction && !reviewedLineContent) {
            return createAppErrorResponse("INVALID_PAYLOAD", "LINE AI review is unavailable for this submission", 400);
        }

        const submission = await db.assignmentSubmission.upsert({
            where: {
                studentId_assignmentId: {
                    studentId,
                    assignmentId
                }
            },
            update: {
                score: finalScore,
                ...(reviewedLineContent || teacherReviewedLineContent
                    ? { content: reviewedLineContent ?? teacherReviewedLineContent }
                    : {}),
            },
            create: {
                studentId,
                assignmentId,
                score: finalScore,
                cheatingLogs: []
            }
        });

        if (lineAiReviewAction || teacherReviewedLineContent) {
            logAuditEvent({
                actorUserId: session.user.id,
                action: lineAiReviewAction
                    ? `${previousReview?.submittedVia === "web" ? "student" : "line"}.assignment_ai_grade.${lineAiReviewAction}`
                    : previousReview?.submittedVia === "web"
                      ? "student.assignment_teacher_reviewed"
                      : "line.assignment_teacher_reviewed",
                category: previousReview?.submittedVia === "line" ? "line" : "classroom",
                targetType: "assignmentSubmission",
                targetId: submission.id,
                metadata: {
                    classroomId: id,
                    assignmentId,
                    studentId,
                    score: finalScore,
                    ...(reviewedCriteria ? { criteria: reviewedCriteria } : {}),
                    ...(previousReview?.aiPreliminaryGrading.status === "graded" ? {
                        aiSuggestedScore: previousReview.aiPreliminaryGrading.suggestedScore,
                        aiModel: previousReview.aiPreliminaryGrading.model,
                        rubricVersion: previousReview.aiPreliminaryGrading.rubricVersion,
                        aiGradedAt: previousReview.aiPreliminaryGrading.gradedAt,
                    } : {}),
                },
            });
        }

        return NextResponse.json({
            success: true,
            submissionId: submission.id,
            score: submission.score,
            content: submission.content,
        });

    } catch (error) {
        console.error("[MANUAL_SCORES_POST]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}

function parseLineAiReviewAction(value: unknown): "accepted" | "edited" | "rejected" | null {
    return value === "accepted" || value === "edited" || value === "rejected" ? value : null;
}

function parseLineAiReviewPreviousScore(content: string | null | undefined): number | null {
    if (!content) return null;
    try {
        const parsed = JSON.parse(content) as { aiPreliminaryReview?: { previousScore?: unknown } };
        const score = parsed.aiPreliminaryReview?.previousScore;
        return typeof score === "number" && Number.isFinite(score) ? score : null;
    } catch {
        return null;
    }
}
