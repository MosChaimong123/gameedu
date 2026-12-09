import type { LineAiPreliminaryGradeResult } from "@/lib/line-bot/ai-grading";
import { parseSubmissionFiles, type AssignmentSubmissionFile } from "@/lib/assignment-submission-files";

export type ParsedLineTextSubmissionContent = {
    mode: "line_text";
    text: string;
    submittedVia: "line";
    aiPreliminaryGrading: LineAiPreliminaryGradeResult;
    aiPreliminaryReview?: LineAiPreliminaryReview | null;
    teacherReview?: LineTeacherReview | null;
    submissionState?: LineSubmissionState;
    revisions?: LineSubmissionRevision[];
};

export type ParsedStudentTextSubmissionContent = {
    mode: "line_text" | "web_text";
    text: string;
    submittedVia: "line" | "web";
    requestId?: string;
    files?: AssignmentSubmissionFile[];
    aiPreliminaryGrading: LineAiPreliminaryGradeResult;
    aiPreliminaryReview?: LineAiPreliminaryReview | null;
    teacherReview?: LineTeacherReview | null;
    submissionState?: LineSubmissionState;
    revisions?: Array<{ revision: number; state: LineSubmissionState; submittedAt: string }>;
};

export type LineSubmissionState = "submitted" | "resubmitted" | "needs_review";

export type LineSubmissionRevision = {
    revision: number;
    state: LineSubmissionState;
    submittedAt: string;
    actorLineUserId: string;
    linkedStudentId: string;
};

export type LineTeacherReview = {
    reviewedAt: string;
    reviewedBy?: string | null;
    score: number;
    feedback?: string;
};

export type LineAiPreliminaryReview = {
    status: "accepted" | "edited" | "rejected";
    score: number | null;
    previousScore?: number;
    reviewedAt: string;
    reviewedBy?: string | null;
    feedback?: string;
    criteria?: Array<{ title: string; score: number; maxScore: number }>;
};

export function buildLineSubmissionContent(
    content: string,
    aiPreliminaryGrade?: LineAiPreliminaryGradeResult,
    revision?: LineSubmissionRevision,
    previousContent?: string | null
): string {
    const previous = parseLineTextSubmissionContent(previousContent);
    const revisions = revision ? [...(previous?.revisions ?? []), revision] : previous?.revisions;
    return JSON.stringify({
        mode: "line_text",
        text: content,
        submittedVia: "line",
        aiPreliminaryGrading: aiPreliminaryGrade ?? { status: "unavailable", reason: "not_requested" },
        ...(!revision && previous?.aiPreliminaryReview ? { aiPreliminaryReview: previous.aiPreliminaryReview } : {}),
        ...(!revision && previous?.teacherReview ? { teacherReview: previous.teacherReview } : {}),
        ...(revision ? { submissionState: revision.state } : previous?.submissionState ? { submissionState: previous.submissionState } : {}),
        ...(revisions?.length ? { revisions } : {}),
    });
}

export function parseLineTextSubmissionContent(content: string | null | undefined): ParsedLineTextSubmissionContent | null {
    if (!content) return null;
    try {
        const parsed = JSON.parse(content) as Partial<ParsedLineTextSubmissionContent>;
        if (parsed.mode !== "line_text" || parsed.submittedVia !== "line") return null;
        if (typeof parsed.text !== "string") return null;
        return {
            mode: "line_text",
            text: parsed.text,
            submittedVia: "line",
            aiPreliminaryGrading: parsed.aiPreliminaryGrading ?? { status: "unavailable", reason: "not_requested" },
            aiPreliminaryReview: parseLineAiPreliminaryReview(parsed.aiPreliminaryReview),
            teacherReview: parseLineTeacherReview(parsed.teacherReview),
            submissionState: parseLineSubmissionState(parsed.submissionState),
            revisions: parseLineSubmissionRevisions(parsed.revisions),
        };
    } catch {
        return null;
    }
}

export function buildWebTextSubmissionContent(
    text: string,
    previousContent: string | null | undefined,
    submittedAt: string,
    aiPreliminaryGrading: LineAiPreliminaryGradeResult = { status: "unavailable", reason: "not_requested" },
    requestId?: string,
    files: AssignmentSubmissionFile[] = []
): string {
    const previous = parseStudentTextSubmissionContent(previousContent);
    const revision = (previous?.revisions?.at(-1)?.revision ?? (previousContent ? 1 : 0)) + 1;
    const state: LineSubmissionState = previous || previousContent ? "resubmitted" : "submitted";
    const revisions = [
        ...(previous?.revisions ?? []),
        { revision, state, submittedAt },
    ];
    return JSON.stringify({
        mode: "web_text",
        text,
        submittedVia: "web",
        ...(requestId ? { requestId } : {}),
        ...(files.length ? { files } : {}),
        submissionState: state,
        revisions,
        aiPreliminaryGrading,
    });
}

export function parseStudentTextSubmissionContent(
    content: string | null | undefined
): ParsedStudentTextSubmissionContent | null {
    const line = parseLineTextSubmissionContent(content);
    if (line) return line;
    if (!content) return null;
    try {
        const parsed = JSON.parse(content) as Record<string, unknown>;
        if (parsed.mode !== "web_text" || parsed.submittedVia !== "web" || typeof parsed.text !== "string") return null;
        const state = parseLineSubmissionState(parsed.submissionState);
        const revisions = Array.isArray(parsed.revisions)
            ? parsed.revisions.flatMap((item) => {
                  if (!item || typeof item !== "object") return [];
                  const revision = item as Record<string, unknown>;
                  const revisionState = parseLineSubmissionState(revision.state);
                  if (!Number.isInteger(revision.revision) || !revisionState || typeof revision.submittedAt !== "string") return [];
                  return [{ revision: Number(revision.revision), state: revisionState, submittedAt: revision.submittedAt }];
              })
            : undefined;
        const files = parseSubmissionFiles(parsed.files);
        if (!files) return null;
        return {
            mode: "web_text",
            text: parsed.text,
            submittedVia: "web",
            ...(typeof parsed.requestId === "string" ? { requestId: parsed.requestId } : {}),
            ...(files.length ? { files } : {}),
            aiPreliminaryGrading: parseAiGrade(parsed.aiPreliminaryGrading),
            teacherReview: parseLineTeacherReview(parsed.teacherReview),
            submissionState: state,
            ...(revisions?.length ? { revisions } : {}),
        };
    } catch {
        return null;
    }
}

function parseAiGrade(value: unknown): LineAiPreliminaryGradeResult {
    if (!value || typeof value !== "object") return { status: "unavailable", reason: "not_requested" };
    const grade = value as Record<string, unknown>;
    if (grade.status === "unavailable") {
        const reason = grade.reason;
        if (reason === "missing_api_key" || reason === "invalid_response" || reason === "generation_failed"
            || reason === "not_requested" || reason === "plan_limit") return { status: "unavailable", reason };
    }
    if (grade.status !== "graded" || typeof grade.suggestedScore !== "number" || typeof grade.maxScore !== "number" || typeof grade.feedback !== "string") {
        return { status: "unavailable", reason: "invalid_response" };
    }
    const criteria = Array.isArray(grade.criteria) ? grade.criteria.flatMap((raw) => {
        if (!raw || typeof raw !== "object") return [];
        const item = raw as Record<string, unknown>;
        if (typeof item.title !== "string" || typeof item.suggestedScore !== "number" || typeof item.maxScore !== "number" || typeof item.evidence !== "string") return [];
        return [{ title: item.title.slice(0, 120), suggestedScore: item.suggestedScore, maxScore: item.maxScore, evidence: item.evidence.slice(0, 400) }];
    }) : undefined;
    return {
        status: "graded",
        suggestedScore: grade.suggestedScore,
        maxScore: grade.maxScore,
        confidence: grade.confidence === "high" || grade.confidence === "medium" ? grade.confidence : "low",
        feedback: grade.feedback.slice(0, 600),
        model: typeof grade.model === "string" ? grade.model.slice(0, 80) : "unknown",
        rubricVersion: typeof grade.rubricVersion === "number" ? grade.rubricVersion : null,
        gradedAt: typeof grade.gradedAt === "string" ? grade.gradedAt : "",
        ...(criteria?.length ? { criteria } : {}),
    };
}

export function markStudentTextSubmissionTeacherReview(
    content: string | null | undefined,
    review: LineTeacherReview
): string | null {
    const line = parseLineTextSubmissionContent(content);
    if (line) return markLineSubmissionTeacherReview(content, review);
    const web = parseStudentTextSubmissionContent(content);
    if (!web || web.mode !== "web_text") return null;
    return JSON.stringify({
        mode: web.mode,
        text: web.text,
        submittedVia: web.submittedVia,
        ...(web.requestId ? { requestId: web.requestId } : {}),
        ...(web.files?.length ? { files: web.files } : {}),
        aiPreliminaryGrading: web.aiPreliminaryGrading,
        teacherReview: review,
        ...(web.submissionState ? { submissionState: web.submissionState } : {}),
        ...(web.revisions?.length ? { revisions: web.revisions } : {}),
    });
}

export function markLineSubmissionTeacherReview(
    content: string | null | undefined,
    review: LineTeacherReview
): string | null {
    const parsed = parseLineTextSubmissionContent(content);
    if (!parsed) return null;
    return JSON.stringify({
        mode: parsed.mode,
        text: parsed.text,
        submittedVia: parsed.submittedVia,
        aiPreliminaryGrading: parsed.aiPreliminaryGrading,
        ...(parsed.aiPreliminaryReview ? { aiPreliminaryReview: parsed.aiPreliminaryReview } : {}),
        teacherReview: review,
        ...(parsed.submissionState ? { submissionState: parsed.submissionState } : {}),
        ...(parsed.revisions?.length ? { revisions: parsed.revisions } : {}),
    });
}

export function markLineAiPreliminaryReview(
    content: string | null | undefined,
    review: LineAiPreliminaryReview
): string | null {
    const parsed = parseStudentTextSubmissionContent(content);
    if (!parsed || parsed.aiPreliminaryGrading.status !== "graded") return null;
    return JSON.stringify({
        mode: parsed.mode,
        text: parsed.text,
        submittedVia: parsed.submittedVia,
        ...(parsed.requestId ? { requestId: parsed.requestId } : {}),
        ...(parsed.files?.length ? { files: parsed.files } : {}),
        aiPreliminaryGrading: parsed.aiPreliminaryGrading,
        aiPreliminaryReview: review,
        ...(parsed.teacherReview ? { teacherReview: parsed.teacherReview } : {}),
        ...(parsed.submissionState ? { submissionState: parsed.submissionState } : {}),
        ...(parsed.revisions?.length ? { revisions: parsed.revisions } : {}),
    });
}

function parseLineAiPreliminaryReview(value: unknown): LineAiPreliminaryReview | null {
    if (!value || typeof value !== "object") return null;
    const review = value as Partial<LineAiPreliminaryReview>;
    if (review.status !== "accepted" && review.status !== "edited" && review.status !== "rejected") return null;
    if (typeof review.reviewedAt !== "string") return null;
    const score = typeof review.score === "number" && Number.isFinite(review.score) ? review.score : null;
    const reviewedBy = typeof review.reviewedBy === "string" ? review.reviewedBy : null;
    const criteria = Array.isArray(review.criteria) ? review.criteria.flatMap((raw) => {
        if (!raw || typeof raw !== "object") return [];
        const item = raw as Record<string, unknown>;
        if (typeof item.title !== "string" || typeof item.score !== "number" || typeof item.maxScore !== "number") return [];
        return [{ title: item.title.slice(0, 120), score: item.score, maxScore: item.maxScore }];
    }) : undefined;
    return {
        status: review.status,
        score,
        ...(typeof review.previousScore === "number" && Number.isFinite(review.previousScore)
            ? { previousScore: review.previousScore }
            : {}),
        reviewedAt: review.reviewedAt,
        reviewedBy,
        ...(typeof review.feedback === "string" ? { feedback: review.feedback.slice(0, 600) } : {}),
        ...(criteria?.length ? { criteria } : {}),
    };
}

function parseLineTeacherReview(value: unknown): LineTeacherReview | null {
    if (!value || typeof value !== "object") return null;
    const review = value as Partial<LineTeacherReview>;
    if (typeof review.reviewedAt !== "string" || typeof review.score !== "number" || !Number.isFinite(review.score)) return null;
    return {
        reviewedAt: review.reviewedAt,
        score: review.score,
        reviewedBy: typeof review.reviewedBy === "string" ? review.reviewedBy : null,
        ...(typeof review.feedback === "string" ? { feedback: review.feedback.slice(0, 600) } : {}),
    };
}

function parseLineSubmissionState(value: unknown): LineSubmissionState | undefined {
    return value === "submitted" || value === "resubmitted" || value === "needs_review" ? value : undefined;
}

function parseLineSubmissionRevisions(value: unknown): LineSubmissionRevision[] | undefined {
    if (!Array.isArray(value)) return undefined;
    const revisions = value.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const revision = item as Partial<LineSubmissionRevision>;
        const state = parseLineSubmissionState(revision.state);
        if (
            typeof revision.revision !== "number" ||
            !Number.isInteger(revision.revision) ||
            !state ||
            typeof revision.submittedAt !== "string" ||
            typeof revision.actorLineUserId !== "string" ||
            typeof revision.linkedStudentId !== "string"
        ) return [];
        return [{
            revision: revision.revision,
            state,
            submittedAt: revision.submittedAt,
            actorLineUserId: revision.actorLineUserId,
            linkedStudentId: revision.linkedStudentId,
        }];
    });
    return revisions.length ? revisions : undefined;
}

export function getLineAssignmentShortCode(assignment: { order?: number | null }): string {
    const order = Number.isFinite(assignment.order) ? Number(assignment.order) : 0;
    return `A${Math.max(0, order) + 1}`;
}

export function matchesLineAssignmentRef(
    assignment: { id: string; name: string; order?: number | null },
    rawRef: string
): boolean {
    const ref = rawRef.trim().toLowerCase();
    if (!ref) return false;
    return (
        assignment.id.toLowerCase() === ref ||
        assignment.name.trim().toLowerCase() === ref ||
        getLineAssignmentShortCode(assignment).toLowerCase() === ref
    );
}
