"use client";

import { Assignment } from "@prisma/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLASSROOM_PANEL_CLASS } from "./classroom-ui";
import { useToast } from "@/components/ui/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import { AlertCircle, AlertTriangle, Check, CheckCircle2, History, Loader2, RotateCcw } from "lucide-react";
import {
    ATTENDANCE_STATUSES,
    attendanceBadgeClass,
    attendanceLabelKey,
    attendanceNameStrikeClass,
    attendanceNameStrikeDecorationClass,
    attendanceOverlayClass,
    attendanceTableBorderClass,
    attendanceTableDimClass,
    normalizeAttendanceStatus,
    type AttendanceStatus,
} from "@/lib/attendance-status";
import { cn } from "@/lib/utils";
import {
    assignmentTypeBadgeClassName,
    dbAssignmentTypeToFormType,
} from "@/lib/assignment-type";
import { assignmentFormTypeLabel } from "@/lib/assignment-form-type-label";
import { formatDeadlineDisplayTh, isAssignmentDeadlinePast } from "@/lib/datetime-local";
import { shouldFlagIntegrityForTeacher } from "@/lib/quiz-integrity";
import { checklistCheckedScore } from "@/lib/academic-score";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import {
    getLocalizedErrorMessageFromResponse,
    tryLocalizeFetchNetworkFailureMessage,
} from "@/lib/ui-error-messages";
import {
    WorksheetSubmissionReviewDialog,
    type WorksheetReviewSaveResult,
} from "@/components/classroom/worksheet-submission-review-dialog";
import { QuizAllowRetakeButton } from "@/components/classroom/quiz-allow-retake-button";
import { parseWorksheetSubmissionContent } from "@/lib/worksheet-review";
import { parseLineTextSubmissionContent, parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { isQuizSubmissionCompleted } from "@/lib/quiz-attempt";
import { LineSubmissionReviewHint, type LineSubmissionReviewAction } from "@/components/classroom/line-submission-review-hint";

type ChecklistItem = string | { text?: string; points?: number };

export type AssignmentWithChecklist = Assignment & {
    checklists?: ChecklistItem[] | null;
};

type StudentScoreMap = Record<string, Record<string, number>>;
type ScoreSaveState = "dirty" | "saving" | "saved" | "error";

type StudentWithSubmissions = ClassroomDashboardViewModel["students"][number];
type StudentSubmission = StudentWithSubmissions["submissions"][number];

const TWO_DECIMAL_SCORE_PATTERN = /^\d*(?:\.\d{0,2})?$/;

function roundScore(value: number) {
    return Math.round(value * 100) / 100;
}

function formatScore(value: number) {
    return roundScore(value).toFixed(2);
}

function formatStudentNumber(order: number | null | undefined, index: number) {
    const number = (Number.isFinite(order) ? Number(order) : index) + 1;
    return String(number).padStart(2, "0");
}

function buildSubmissionMap(students: StudentWithSubmissions[]) {
    const map: Record<string, Record<string, StudentSubmission>> = {};
    students.forEach((student) => {
        map[student.id] = {};
        (student.submissions ?? []).forEach((submission) => {
            map[student.id][submission.assignmentId] = submission;
        });
    });
    return map;
}

function buildInitialScores(students: StudentWithSubmissions[]) {
    const next: StudentScoreMap = {};
    students.forEach((student) => {
        next[student.id] = {};
        (student.submissions ?? []).forEach((submission) => {
            next[student.id][submission.assignmentId] = submission.score;
        });
    });
    return next;
}

interface ClassroomTableProps {
    classId: string;
    students: StudentWithSubmissions[];
    assignments: AssignmentWithChecklist[];
    isAttendanceMode?: boolean;
    isSelectMultiple?: boolean;
    selectedStudentIds?: string[];
    onStudentClick?: (student: StudentWithSubmissions) => void;
    onOpenBehaviorHistory?: (studentId: string) => void;
    onAttendanceChange?: (studentId: string, status: AttendanceStatus) => void;
    /** Scroll to and briefly highlight this assignment (desktop column or mobile card block). */
    highlightAssignmentId?: string | null;
    viewMode?: "full" | "attendance" | "behavior" | "review";
    assignmentEmptyMessage?: string;
}

export function ClassroomTable({ 
    classId, 
    students, 
    assignments, 
    isAttendanceMode = false,
    isSelectMultiple = false,
    selectedStudentIds = [],
    onStudentClick,
    onOpenBehaviorHistory,
    onAttendanceChange,
    highlightAssignmentId = null,
    viewMode = "full",
    assignmentEmptyMessage,
}: ClassroomTableProps) {
    const { t, language } = useLanguage();
    const attendanceChoices = (student: StudentWithSubmissions, mobile: boolean) => (
        <div role="radiogroup" aria-label={`${student.name} — ${t("status")}`} className={mobile ? "grid grid-cols-3 gap-2" : "flex min-w-[660px] justify-center gap-1.5"}>
            {ATTENDANCE_STATUSES.map((status) => (
                <label key={status} className="min-w-0 cursor-pointer">
                    <input
                        type="radio"
                        name={`attendance-${student.id}-${mobile ? "mobile" : "desktop"}`}
                        value={status}
                        checked={normalizeAttendanceStatus(student.attendance) === status}
                        onChange={() => onAttendanceChange?.(student.id, status)}
                        className="peer sr-only"
                    />
                    <span className="flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-center text-xs font-bold text-slate-700 transition-colors peer-checked:border-sky-600 peer-checked:bg-sky-100 peer-checked:text-sky-900 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-500 peer-focus-visible:ring-offset-2">
                        {t(attendanceLabelKey(status))}
                    </span>
                </label>
            ))}
        </div>
    );

    useEffect(() => {
        if (!highlightAssignmentId) return;
        const desktop = document.getElementById(`assignment-col-${highlightAssignmentId}`);
        const mobile = document.querySelector(`[data-assignment-anchor="${highlightAssignmentId}"]`);
        const el = desktop ?? mobile;
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        el.classList.add("ring-2", "ring-indigo-500", "ring-offset-2");
        const timer = window.setTimeout(() => {
            el.classList.remove("ring-2", "ring-indigo-500", "ring-offset-2");
        }, 2800);
        return () => window.clearTimeout(timer);
    }, [highlightAssignmentId]);
    const sortedStudents = useMemo(
        () => [...students].sort((a, b) => a.order - b.order),
        [students]
    );
    const [scores, setScores] = useState<StudentScoreMap>(() => buildInitialScores(sortedStudents));
    const [submissionMap, setSubmissionMap] = useState<Record<string, Record<string, StudentSubmission>>>(
        () => buildSubmissionMap(sortedStudents)
    );
    const [savingChecklist, setSavingChecklist] = useState<string | null>(null);
    const [savingLineAiReview, setSavingLineAiReview] = useState<string | null>(null);
    const [scoreSaveStates, setScoreSaveStates] = useState<Record<string, ScoreSaveState>>({});
    const savingScoreKeys = useRef(new Set<string>());
    const [refreshingSubmissions, setRefreshingSubmissions] = useState(false);
    const [activeWorksheetReviewKey, setActiveWorksheetReviewKey] = useState<string | null>(null);
    const { toast } = useToast();

    useEffect(() => {
        setScores(buildInitialScores(sortedStudents));
        setSubmissionMap(buildSubmissionMap(sortedStudents));
        setScoreSaveStates({});
    }, [sortedStudents]);

    const getLiveSubmission = useCallback(
        (studentId: string, assignmentId: string) => submissionMap[studentId]?.[assignmentId] ?? null,
        [submissionMap]
    );

    const pendingHomeworkReviews = useMemo(() => assignments.flatMap((assignment) => {
        const assignmentType = dbAssignmentTypeToFormType(assignment.type);
        if (assignmentType === "checklist" || assignmentType === "quiz" || assignmentType === "worksheet") return [];
        return sortedStudents.flatMap((student) => {
            const submission = getLiveSubmission(student.id, assignment.id);
            const content = parseStudentTextSubmissionContent(submission?.content);
            if (!submission || !content || content.teacherReview || content.aiPreliminaryReview) return [];
            return [{ assignment, student, submission, content }];
        });
    }), [assignments, getLiveSubmission, sortedStudents]);

    const refreshableAssignments = useMemo(
        () =>
            assignments.filter((assignment) => {
                const formType = dbAssignmentTypeToFormType(assignment.type);
                return formType === "quiz" || formType === "worksheet";
            }),
        [assignments]
    );

    const pendingWorksheetReviews = useMemo(() => {
        return assignments.flatMap((assignment) => {
            if (dbAssignmentTypeToFormType(assignment.type) !== "worksheet") {
                return [];
            }
            return sortedStudents.flatMap((student) => {
                const submission = getLiveSubmission(student.id, assignment.id);
                if (!submission) return [];
                const parsed = parseWorksheetSubmissionContent(submission.content);
                if (!parsed) return [];
                const pendingCount = parsed.itemResults.filter((item) => item.needsReview).length;
                if (pendingCount === 0) return [];
                return [
                    {
                        assignment,
                        student,
                        submission,
                        pendingCount,
                    },
                ];
            });
        });
    }, [assignments, getLiveSubmission, sortedStudents]);

    const worksheetReviewSummary = useMemo(() => {
        let submitted = 0;
        let reviewed = 0;
        assignments.forEach((assignment) => {
            if (dbAssignmentTypeToFormType(assignment.type) !== "worksheet") return;
            sortedStudents.forEach((student) => {
                const submission = getLiveSubmission(student.id, assignment.id);
                if (!submission) return;
                const parsed = parseWorksheetSubmissionContent(submission.content);
                if (!parsed) return;
                submitted += 1;
                if (!parsed.itemResults.some((item) => item.needsReview)) {
                    reviewed += 1;
                }
            });
        });
        return { submitted, reviewed };
    }, [assignments, getLiveSubmission, sortedStudents]);

    const applyWorksheetReviewResult = useCallback((
        studentId: string,
        assignmentId: string,
        result: WorksheetReviewSaveResult
    ) => {
        setSubmissionMap((prev) => ({
            ...prev,
            [studentId]: {
                ...(prev[studentId] ?? {}),
                [assignmentId]: {
                    ...prev[studentId]?.[assignmentId],
                    score: result.score,
                    content: result.content,
                    updatedAt: new Date(),
                },
            },
        }));
        setScores((prev) => ({
            ...prev,
            [studentId]: {
                ...(prev[studentId] ?? {}),
                [assignmentId]: result.score,
            },
        }));
    }, []);

    const resolveMutationFailureDescription = (
        error: unknown,
        fallbackTranslationKey: string
    ) => {
        const raw = error instanceof Error ? error.message : null;
        return (
            tryLocalizeFetchNetworkFailureMessage(raw, t) ??
            raw ??
            t(fallbackTranslationKey)
        );
    };

    const handleScoreChange = (studentId: string, assignmentId: string, value: string, maxScore: number) => {
        if (value !== "" && !TWO_DECIMAL_SCORE_PATTERN.test(value)) return;

        let numValue = value === "" ? 0 : Number(value);
        if (isNaN(numValue)) return;
        
        if (numValue < 0) numValue = 0;
        if (numValue > maxScore) numValue = maxScore;
        numValue = Math.round(numValue * 100) / 100;
        
        setScores(prev => ({
            ...prev,
            [studentId]: {
                ...prev[studentId],
                [assignmentId]: numValue
            }
        }));
        setScoreSaveStates((prev) => ({ ...prev, [`${studentId}-${assignmentId}`]: "dirty" }));
    };

    const handleBlur = async (studentId: string, assignmentId: string) => {
        const saveKey = `${studentId}-${assignmentId}`;
        if (savingScoreKeys.current.has(saveKey)) return;
        const currentScore = scores[studentId][assignmentId] || 0;
        const originalSubmission = getLiveSubmission(studentId, assignmentId) ?? undefined;
        const originalScore = originalSubmission?.score || 0;
        const lineSubmission = parseLineTextSubmissionContent(originalSubmission?.content);
        const lastAiReview = lineSubmission?.aiPreliminaryReview;
        const aiReferenceScore = lastAiReview?.score ?? (lineSubmission?.aiPreliminaryGrading.status === "graded"
            ? lineSubmission.aiPreliminaryGrading.suggestedScore
            : null);
        const shouldMarkLineAiEdited =
            lineSubmission?.aiPreliminaryGrading.status === "graded" &&
            lastAiReview?.status !== "rejected" &&
            currentScore !== aiReferenceScore;
        
        if (currentScore === originalScore) {
            setScoreSaveStates((prev) => ({ ...prev, [saveKey]: "saved" }));
            return;
        }

        savingScoreKeys.current.add(saveKey);
        setScoreSaveStates((prev) => ({ ...prev, [saveKey]: "saving" }));
        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${assignmentId}/manual-scores`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    studentId,
                    score: currentScore,
                    ...(shouldMarkLineAiEdited ? { lineAiReviewAction: "edited" } : {}),
                })
            });

            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastAcademicScoreSaveFailedDesc",
                        t,
                        language
                    )
                );
            }
            const data = (await res.json()) as { submissionId: string; score: number; content?: string | null };
            setScores((prev) => ({
                ...prev,
                [studentId]: { ...(prev[studentId] ?? {}), [assignmentId]: data.score },
            }));
            setSubmissionMap((prev) => ({
                ...prev,
                [studentId]: {
                    ...(prev[studentId] ?? {}),
                    [assignmentId]: {
                        ...(prev[studentId]?.[assignmentId] ?? originalSubmission ?? {
                            id: data.submissionId,
                            assignmentId,
                            studentId,
                            score: data.score,
                            content: null,
                            cheatingLogs: [],
                            attemptStartedAt: null,
                            quizCompletedAt: null,
                            submittedAt: new Date(),
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        }),
                        id: data.submissionId,
                        assignmentId,
                        score: data.score,
                        content: data.content ?? originalSubmission?.content ?? null,
                    },
                },
            }));
            setScoreSaveStates((prev) => ({ ...prev, [saveKey]: "saved" }));
            // student.behaviorPoints tracks behavior (skill) points only.
            // Academic scores are stored in submissions, computed separately.
        } catch (error) {
            toast({
                title: t("toastAcademicScoreSaveFailedTitle"),
                description: resolveMutationFailureDescription(
                    error,
                    "toastAcademicScoreSaveFailedDesc"
                ),
                variant: "destructive",
            });
            setScoreSaveStates((prev) => ({ ...prev, [saveKey]: "error" }));
        } finally {
            savingScoreKeys.current.delete(saveKey);
        }
    };

    const handleApplyLineAiScore = async (
        studentId: string,
        assignmentId: string,
        nextScore: number,
        maxScore: number,
        action: LineSubmissionReviewAction,
        feedback: string,
        criteria?: Array<{ title: string; score: number; maxScore: number }>
    ): Promise<boolean> => {
        const boundedScore = Math.max(0, Math.min(maxScore, nextScore));
        const originalSubmission = getLiveSubmission(studentId, assignmentId) ?? undefined;
        const key = `${studentId}-${assignmentId}`;
        setSavingLineAiReview(key);
        setScores((prev) => ({
            ...prev,
            [studentId]: {
                ...(prev[studentId] ?? {}),
                [assignmentId]: boundedScore,
            },
        }));

        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${assignmentId}/manual-scores`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    studentId,
                    score: boundedScore,
                    ...(action !== "teacher_review" ? { lineAiReviewAction: action } : {}),
                    feedback,
                    ...(criteria ? { aiReviewCriteria: criteria } : {}),
                }),
            });

            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastAcademicScoreSaveFailedDesc",
                        t,
                        language
                    )
                );
            }

            const data = (await res.json()) as { submissionId: string; score: number; content?: string | null };
            setScores((prev) => ({
                ...prev,
                [studentId]: { ...(prev[studentId] ?? {}), [assignmentId]: data.score },
            }));
            setSubmissionMap((prev) => ({
                ...prev,
                [studentId]: {
                    ...(prev[studentId] ?? {}),
                    [assignmentId]: {
                        ...(prev[studentId]?.[assignmentId] ?? originalSubmission ?? {
                            id: data.submissionId,
                            assignmentId,
                            studentId,
                            score: data.score,
                            content: null,
                            cheatingLogs: [],
                            attemptStartedAt: null,
                            quizCompletedAt: null,
                            submittedAt: new Date(),
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        }),
                        id: data.submissionId,
                        assignmentId,
                        score: data.score,
                        content: data.content ?? originalSubmission?.content ?? null,
                    },
                },
            }));
            return true;
        } catch (error) {
            toast({
                title: t("toastAcademicScoreSaveFailedTitle"),
                description: resolveMutationFailureDescription(error, "toastAcademicScoreSaveFailedDesc"),
                variant: "destructive",
            });
            setScores((prev) => ({
                ...prev,
                [studentId]: {
                    ...(prev[studentId] ?? {}),
                    [assignmentId]: originalSubmission?.score ?? 0,
                },
            }));
            return false;
        } finally {
            setSavingLineAiReview(null);
        }
    };

    const handleRetryAiReview = async (studentId: string, assignmentId: string, submissionId: string): Promise<boolean> => {
        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${assignmentId}/ai-review`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ submissionId }),
            });
            if (!res.ok) throw new Error("AI_REVIEW_FAILED");
            const data = await res.json() as { content: string };
            setSubmissionMap((prev) => {
                const current = prev[studentId]?.[assignmentId];
                if (!current) return prev;
                return { ...prev, [studentId]: { ...prev[studentId], [assignmentId]: { ...current, content: data.content } } };
            });
            return true;
        } catch {
            return false;
        }
    };

    const handleSaveHomeworkRubric = async (assignmentId: string, criteria: Array<{ title: string; description: string; points: number }>): Promise<boolean> => {
        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${assignmentId}`, {
                method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ gradingRubric: { version: 1, criteria } }),
            });
            return res.ok;
        } catch { return false; }
    };

    const handleRefreshAllSubmissions = async () => {
        if (refreshingSubmissions || refreshableAssignments.length === 0 || sortedStudents.length === 0) return;
        setRefreshingSubmissions(true);
        try {
            const targets = sortedStudents.flatMap((student) =>
                refreshableAssignments.map((assignment) => ({
                    studentId: student.id,
                    assignmentId: assignment.id,
                    maxScore: assignment.maxScore,
                }))
            );
            const results = await Promise.allSettled(
                targets.map(async (target) => {
                    const res = await fetch(
                        `/api/classrooms/${classId}/assignments/${target.assignmentId}/submission?studentId=${target.studentId}`
                    );
                    if (!res.ok) {
                        throw new Error(
                            await getLocalizedErrorMessageFromResponse(res, "toastGenericError", t, language)
                        );
                    }
                    const data = (await res.json()) as { submission?: StudentSubmission | null };
                    return { ...target, submission: data.submission ?? null };
                })
            );

            const fulfilled = results
                .filter((result): result is PromiseFulfilledResult<{
                    studentId: string;
                    assignmentId: string;
                    maxScore: number;
                    submission: StudentSubmission | null;
                }> => result.status === "fulfilled")
                .map((result) => result.value);
            const failed = results.length - fulfilled.length;

            setSubmissionMap((prev) => {
                const next: Record<string, Record<string, StudentSubmission>> = {};
                sortedStudents.forEach((student) => {
                    next[student.id] = { ...(prev[student.id] ?? {}) };
                });
                fulfilled.forEach(({ studentId, assignmentId, submission }) => {
                    next[studentId] = { ...(next[studentId] ?? {}) };
                    if (submission) {
                        next[studentId][assignmentId] = submission;
                    } else {
                        delete next[studentId][assignmentId];
                    }
                });
                return next;
            });

            setScores((prev) => ({
                ...prev,
                ...fulfilled.reduce<StudentScoreMap>((acc, { studentId, assignmentId, maxScore, submission }) => {
                    acc[studentId] = {
                        ...(acc[studentId] ?? prev[studentId] ?? {}),
                        [assignmentId]: submission ? Math.min(submission.score, maxScore) : 0,
                    };
                    return acc;
                }, {}),
            }));

            if (failed > 0) {
                toast({
                    title: t("toastGenericError"),
                    description: t("toastGenericError"),
                    variant: "destructive",
                });
            }
        } catch (error) {
            toast({
                title: t("toastGenericError"),
                description: resolveMutationFailureDescription(error, "toastGenericError"),
                variant: "destructive",
            });
        } finally {
            setRefreshingSubmissions(false);
        }
    };

    // Toggle a single checklist item bit: score is stored as bitmask
    // Item 0 = bit 0, item 1 = bit 1, etc.
    const handleChecklistToggle = async (
        studentId: string,
        assignment: Assignment,
        itemIndex: number
    ) => {
        const key = `${studentId}-${assignment.id}`;
        setSavingChecklist(key);

        const currentScore = scores[studentId]?.[assignment.id] ?? 0;
        const bit = 1 << itemIndex;
        const isChecked = (currentScore & bit) !== 0;
        const newScore = isChecked ? currentScore & ~bit : currentScore | bit;

        // Optimistic UI update
        setScores(prev => ({
            ...prev,
            [studentId]: {
                ...prev[studentId],
                [assignment.id]: newScore
            }
        }));

        const originalScore = currentScore;

        try {
            const res = await fetch(`/api/classrooms/${classId}/assignments/${assignment.id}/manual-scores`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ studentId, score: newScore })
            });

            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastChecklistSaveFailedDesc",
                        t,
                        language
                    )
                );
            }
            await res.json();
        } catch (error) {
            toast({
                title: t("toastChecklistSaveFailedTitle"),
                description: resolveMutationFailureDescription(
                    error,
                    "toastChecklistSaveFailedDesc"
                ),
                variant: "destructive",
            });
            setScores(prev => ({
                ...prev,
                [studentId]: { ...prev[studentId], [assignment.id]: originalScore }
            }));
        } finally {
            setSavingChecklist(null);
        }
    };

    // Helper: calculate total academic points for a student from the reactive scores state
    const calculateTotalAcademicPoints = (studentId: string) => {
        return roundScore(assignments.reduce((sum, a) => {
            const score = scores[studentId]?.[a.id] ?? 0;
            if (dbAssignmentTypeToFormType(a.type) === "checklist") {
                return sum + checklistCheckedScore(score, a.checklists ?? []);
            }
            return sum + score;
        }, 0));
    };

    return (
        <div className="flex h-full min-h-0 flex-col gap-3">
            {viewMode === "review" && pendingHomeworkReviews.length > 0 && (
                <section className="rounded-2xl border border-violet-200 bg-violet-50 p-4" aria-label="การบ้านรอตรวจ">
                    <h3 className="font-bold text-violet-900">การบ้านรอตรวจ ({pendingHomeworkReviews.length})</h3>
                    <div className="mt-3 flex flex-wrap gap-3">
                        {pendingHomeworkReviews.map(({ assignment, student, submission, content }) => (
                            <div key={submission.id} className="min-w-52 rounded-xl border border-violet-200 bg-white p-3">
                                <p className="font-semibold text-slate-900">{student.name}</p>
                                <p className="text-xs text-slate-600">{assignment.name}</p>
                                <div className="mt-2">
                                    <LineSubmissionReviewHint
                                        content={content}
                                        submissionId={submission.id}
                                        currentScore={scores[student.id]?.[assignment.id] ?? 0}
                                        maxScore={assignment.maxScore}
                                        rubric={assignment.gradingRubric as { version?: number; criteria?: Array<{ title: string; description: string; points: number }> } | null}
                                        applying={savingLineAiReview === `${student.id}-${assignment.id}`}
                                        onRetryAi={assignment.type === "homework" && content.submittedVia === "web"
                                            ? () => handleRetryAiReview(student.id, assignment.id, submission.id) : undefined}
                                        onSaveRubric={assignment.type === "homework" ? (criteria) => handleSaveHomeworkRubric(assignment.id, criteria) : undefined}
                                        onReviewAction={(action, score, feedback, criteria) => handleApplyLineAiScore(student.id, assignment.id, score, assignment.maxScore, action, feedback, criteria)}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}
            {viewMode === "review" && worksheetReviewSummary.submitted > 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <p className="text-sm font-black text-amber-900">
                                {t("worksheetReviewQueueTitle")}
                            </p>
                            <p className="text-xs font-semibold text-amber-700">
                                {t("worksheetReviewQueueSubtitle", { count: pendingWorksheetReviews.length })}
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs font-bold">
                            <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">
                                {t("worksheetReviewPendingSummary", { count: pendingWorksheetReviews.length })}
                            </span>
                            <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-700">
                                {t("worksheetReviewCompletedSummary", { count: worksheetReviewSummary.reviewed })}
                            </span>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {pendingWorksheetReviews.map((entry, index) => {
                            const reviewKey = `${entry.assignment.id}-${entry.student.id}`;
                            const nextEntry = pendingWorksheetReviews.length > 1
                                ? pendingWorksheetReviews[(index + 1) % pendingWorksheetReviews.length]
                                : null;
                            return (
                            <div
                                key={reviewKey}
                                className="rounded-2xl border border-amber-200 bg-white px-3 py-2"
                            >
                                <p className="text-sm font-bold text-slate-900">{entry.student.name}</p>
                                <p className="text-xs text-slate-500">{entry.assignment.name}</p>
                                <div className="mt-2">
                                    <WorksheetSubmissionReviewDialog
                                        classId={classId}
                                        assignment={entry.assignment}
                                        studentName={entry.student.name}
                                        submission={entry.submission}
                                        pendingCountOverride={entry.pendingCount}
                                        triggerClassName="h-8 rounded-lg px-2 text-[11px]"
                                        open={activeWorksheetReviewKey === reviewKey}
                                        onOpenChange={(nextOpen) =>
                                            setActiveWorksheetReviewKey(nextOpen ? reviewKey : null)
                                        }
                                        onSaved={(result) =>
                                            applyWorksheetReviewResult(
                                                entry.student.id,
                                                entry.assignment.id,
                                                result
                                            )
                                        }
                                        onSaveAndNext={() => {
                                            if (nextEntry) {
                                                setActiveWorksheetReviewKey(
                                                    `${nextEntry.assignment.id}-${nextEntry.student.id}`
                                                );
                                            } else {
                                                setActiveWorksheetReviewKey(null);
                                                toast({
                                                    title: t("worksheetReviewQueueCompleteTitle"),
                                                    description: t("worksheetReviewQueueCompleteDescription"),
                                                });
                                            }
                                        }}
                                        queuePosition={{
                                            current: index + 1,
                                            total: pendingWorksheetReviews.length,
                                        }}
                                    />
                                </div>
                            </div>
                            );
                        })}
                    </div>
                </div>
            ) : null}

        {viewMode === "review" && pendingHomeworkReviews.length === 0 && pendingWorksheetReviews.length === 0 && (
            <div className={`${CLASSROOM_PANEL_CLASS} p-8 text-center text-slate-600`}>{t("classroomReviewEmpty")}</div>
        )}
        {viewMode !== "review" && <div className={`${CLASSROOM_PANEL_CLASS} flex h-full min-h-0 flex-col overflow-hidden text-sm`}>
            {refreshableAssignments.length > 0 && sortedStudents.length > 0 ? (
                <div className="flex shrink-0 justify-end border-b border-slate-200 bg-slate-50/70 px-3 py-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRefreshAllSubmissions()}
                        disabled={refreshingSubmissions}
                        className="h-9 rounded-lg px-3 text-xs font-bold"
                    >
                        {refreshingSubmissions ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <RotateCcw className="mr-2 h-4 w-4" />
                        )}
                        {t("refresh")}
                    </Button>
                </div>
            ) : null}

            {/* Mobile: stacked cards (touch-friendly) */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 md:hidden">
                {sortedStudents.length === 0 ? (
                    <div className="py-12 text-center text-slate-500">{t("noStudentsYet")}</div>
                ) : (
                    sortedStudents.map((student, index) => (
                        <div
                            key={student.id}
                            className={cn(
                                "space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 shadow-sm",
                                selectedStudentIds.includes(student.id) && "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200"
                            )}
                        >
                            <div
                                role={onStudentClick ? "button" : undefined}
                                tabIndex={onStudentClick ? 0 : undefined}
                                aria-pressed={onStudentClick && isSelectMultiple ? selectedStudentIds.includes(student.id) : undefined}
                                onClick={() => onStudentClick?.(student)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" || event.key === " ") {
                                        event.preventDefault();
                                        onStudentClick?.(student);
                                    }
                                }}
                                className={cn("flex items-start gap-3 rounded-xl", onStudentClick && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500")}
                            >
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <div className={cn(
                                        "relative flex h-10 min-w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-indigo-200 bg-indigo-50 px-2 text-sm font-black tabular-nums text-indigo-700 shadow-sm",
                                        attendanceTableDimClass(normalizeAttendanceStatus(student.attendance)),
                                        attendanceTableBorderClass(normalizeAttendanceStatus(student.attendance))
                                    )}>
                                        <span aria-hidden="true">{formatStudentNumber(student.order, index)}</span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className={cn(
                                            "truncate font-bold text-slate-800",
                                            attendanceNameStrikeClass(normalizeAttendanceStatus(student.attendance))
                                        )}>
                                            {student.name}
                                        </p>
                                        {student.nickname && (
                                            <p className="truncate text-xs italic text-slate-500">({student.nickname})</p>
                                        )}
                                        {isAttendanceMode && normalizeAttendanceStatus(student.attendance) !== "PRESENT" && (
                                            <span className={cn(
                                                "mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-black uppercase text-white",
                                                attendanceBadgeClass(normalizeAttendanceStatus(student.attendance))
                                            )}>
                                                {t(attendanceLabelKey(normalizeAttendanceStatus(student.attendance)))}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className={cn("grid gap-2 rounded-xl bg-white/90 p-3", viewMode === "full" && "grid-cols-2")}>
                                {viewMode !== "attendance" && (viewMode === "behavior" && onOpenBehaviorHistory ? (
                                    <button type="button" onClick={() => onOpenBehaviorHistory(student.id)} aria-label={`${t("tooltipOpenBehaviorHistory")}: ${student.name}`} className="min-h-11 rounded-lg bg-emerald-50 px-3 py-2 text-center text-emerald-700 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                                        <span className="block text-[10px] font-bold uppercase tracking-wide">{t("classroomTableBehaviorShort")}</span>
                                        <span className="inline-flex items-center gap-1 text-xl font-black"><History className="h-4 w-4" aria-hidden="true" />{student.behaviorPoints}</span>
                                    </button>
                                ) : (
                                    <div className="rounded-lg bg-emerald-50 px-3 py-2 text-center">
                                        <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">{t("classroomTableBehaviorShort")}</p>
                                        <p className="text-xl font-black text-emerald-600">{student.behaviorPoints}</p>
                                    </div>
                                ))}
                                {viewMode === "full" && <div className="rounded-lg bg-blue-50 px-3 py-2 text-center">
                                    <p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">{t("academicPointsColumnLabel")}</p>
                                    <p className="text-xl font-black text-blue-600">{formatScore(calculateTotalAcademicPoints(student.id))}</p>
                                </div>}
                                {viewMode === "attendance" && attendanceChoices(student, true)}
                            </div>

                            {viewMode === "full" && assignments.length > 0 && (
                                <div className="space-y-3 border-t border-slate-200/80 pt-3">
                                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("classroomTableMissionsSection")}</p>
                                    {assignments.map((a) => {
                                        const formType = dbAssignmentTypeToFormType(a.type);
                                        const dl = formatDeadlineDisplayTh(a.deadline);
                                        const dlPast = isAssignmentDeadlinePast(a.deadline);
                                        return (
                                        <div
                                            key={a.id}
                                            data-assignment-anchor={a.id}
                                            className="rounded-xl border border-slate-200 bg-white p-3"
                                        >
                                            <p className="mb-1 font-semibold text-slate-800">{a.name}</p>
                                            <div className="mb-2 flex flex-wrap items-center gap-1">
                                                <span
                                                    className={cn(
                                                        "rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wide",
                                                        assignmentTypeBadgeClassName(formType)
                                                    )}
                                                >
                                                    {assignmentFormTypeLabel(t, formType)}
                                                </span>
                                                {dl ? (
                                                    <span
                                                        className={cn(
                                                            "text-[10px] font-bold",
                                                            dlPast ? "text-red-600" : "text-amber-700"
                                                        )}
                                                    >
                                                        {t("classroomTableDuePrefix")} {dl}
                                                    </span>
                                                ) : null}
                                            </div>
                                            {a.description?.trim() ? (
                                                <p className="mb-2 line-clamp-2 text-[11px] font-medium text-slate-500">
                                                    {a.description.trim()}
                                                </p>
                                            ) : null}
                                            {(formType === "score" || formType === "homework") && (
                                                (() => {
                                                    const lineSubmission = parseStudentTextSubmissionContent(
                                                        getLiveSubmission(student.id, a.id)?.content
                                                    );
                                                     const saveKey = `${student.id}-${a.id}`;
                                                     const saveStatus = scoreSaveStates[saveKey];
                                                    return (
                                                        <div className="space-y-2">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="text-xs text-slate-500">{t("maxScore", { score: a.maxScore })}</span>
                                                                <Input
                                                                    type="number"
                                                                    min={0}
                                                                    max={a.maxScore}
                                                                    step={0.01}
                                                                    inputMode="decimal"
                                                                    className={cn(
                                                                        "h-11 min-h-[44px] max-w-[8rem] text-center text-base font-semibold touch-manipulation",
                                                                        (scores[student.id]?.[a.id] ?? 0) > a.maxScore && "border-red-500 ring-red-500"
                                                                    )}
                                                                    value={scores[student.id]?.[a.id] ?? ""}
                                                                    onChange={(e) => handleScoreChange(student.id, a.id, e.target.value, a.maxScore)}
                                                                    onBlur={() => handleBlur(student.id, a.id)}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === "Enter") e.currentTarget.blur();
                                                                    }}
                                                                     aria-describedby={`score-save-status-${saveKey}`}
                                                                />
                                                            </div>
                                                             <div id={`score-save-status-${saveKey}`} className="min-h-5 text-xs font-semibold" aria-live="polite">
                                                                 {saveStatus === "saving" ? (
                                                                     <span className="inline-flex items-center gap-1.5 text-sky-700"><Loader2 className="h-3.5 w-3.5 animate-spin" />{t("classroomScoreSaving")}</span>
                                                                 ) : saveStatus === "saved" ? (
                                                                     <span className="inline-flex items-center gap-1.5 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />{t("classroomScoreSaved")}</span>
                                                                 ) : saveStatus === "error" ? (
                                                                     <button type="button" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-red-700 underline-offset-2 hover:underline" onClick={() => void handleBlur(student.id, a.id)}>
                                                                         <AlertCircle className="h-3.5 w-3.5" />{t("classroomScoreSaveRetry")}
                                                                     </button>
                                                                 ) : saveStatus === "dirty" ? (
                                                                     <span className="text-amber-700">{t("classroomScoreUnsaved")}</span>
                                                                 ) : null}
                                                             </div>
                                                            {lineSubmission && <span className="text-xs text-slate-500">{t("classroomReviewSubmitted")}</span>}
                                                        </div>
                                                    );
                                                })()
                                            )}
                                            {formType === "checklist" && (
                                                <div className="space-y-2">
                                                    <span className={cn(
                                                        "inline-block rounded-full px-2 py-0.5 text-xs font-bold",
                                                        checklistCheckedScore(scores[student.id]?.[a.id] ?? 0, a.checklists ?? []) === a.maxScore
                                                            ? "bg-emerald-100 text-emerald-700"
                                                            : "bg-slate-100 text-slate-600"
                                                    )}>
                                                        {t("classroomTableChecklistScoreDisplay", {
                                                            current: checklistCheckedScore(scores[student.id]?.[a.id] ?? 0, a.checklists ?? []),
                                                            max: a.maxScore,
                                                        })}
                                                    </span>
                                                    <div className="flex flex-wrap gap-2">
                                                        {(a.checklists ?? []).map((item, i) => {
                                                            const bitmask = scores[student.id]?.[a.id] ?? 0;
                                                            const isChecked = (bitmask & (1 << i)) !== 0;
                                                            const saving = savingChecklist === `${student.id}-${a.id}`;
                                                            const itemText = typeof item === "object" ? item.text : item;
                                                            return (
                                                                <button
                                                                    key={i}
                                                                    type="button"
                                                                    title={itemText}
                                                                    disabled={saving}
                                                                    onClick={() => handleChecklistToggle(student.id, a, i)}
                                                                    className={cn(
                                                                        "flex h-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border-2 transition-all touch-manipulation",
                                                                        isChecked
                                                                            ? "border-emerald-600 bg-emerald-500 text-white shadow-sm"
                                                                            : "border-slate-200 bg-white text-transparent hover:border-emerald-300 hover:bg-emerald-50",
                                                                        saving && "cursor-wait opacity-50"
                                                                    )}
                                                                >
                                                                    <Check className="h-5 w-5 stroke-[3]" />
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                            {formType === "quiz" && (
                                                <div className="space-y-1 text-center">
                                                    {(() => {
                                                        const sub = getLiveSubmission(student.id, a.id);
                                                        const flagged =
                                                            sub &&
                                                            shouldFlagIntegrityForTeacher(sub.cheatingLogs);
                                                        const quizDone =
                                                            sub &&
                                                            isQuizSubmissionCompleted({
                                                                score: sub.score,
                                                                attemptStartedAt: sub.attemptStartedAt,
                                                                quizCompletedAt: sub.quizCompletedAt,
                                                            });
                                                        return sub && quizDone ? (
                                                            <div className="flex flex-col items-center gap-1">
                                                                <p className="text-sm font-black text-indigo-600">
                                                                    {t("classroomTableQuizScoreDisplay", { current: sub.score, max: a.maxScore })}
                                                                </p>
                                                                {flagged ? (
                                                                    <span
                                                                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                                                                        title={t("classroomTableIntegrityTooltip")}
                                                                    >
                                                                        <AlertTriangle className="h-3 w-3 shrink-0" />
                                                                        {t("classroomTableIntegrityShort")}
                                                                    </span>
                                                                ) : null}
                                                                <QuizAllowRetakeButton
                                                                    classId={classId}
                                                                    assignmentId={a.id}
                                                                    studentId={student.id}
                                                                    onRetakeGranted={() => {
                                                                        setSubmissionMap((prev) => {
                                                                            const next = {
                                                                                ...prev,
                                                                                [student.id]: { ...(prev[student.id] ?? {}) },
                                                                            };
                                                                            delete next[student.id][a.id];
                                                                            return next;
                                                                        });
                                                                        setScores((prev) => ({
                                                                            ...prev,
                                                                            [student.id]: {
                                                                                ...(prev[student.id] ?? {}),
                                                                                [a.id]: 0,
                                                                            },
                                                                        }));
                                                                    }}
                                                                    className="h-9 min-h-[36px] rounded-xl text-[10px]"
                                                                />
                                                            </div>
                                                        ) : sub ? (
                                                            <p className="text-[11px] font-semibold text-amber-700">
                                                                {t("classroomTableQuizInProgress")}
                                                            </p>
                                                        ) : (
                                                            <div className="flex flex-col items-center gap-2">
                                                                <p className="text-[11px] font-semibold text-slate-400">
                                                                    {t("classroomTableNotSubmitted")}
                                                                </p>
                                                            </div>
                                                        );
                                                    })()}
                                                    <p className="text-[10px] text-slate-500">
                                                        {t("classroomTableQuizSubmitHint")}
                                                    </p>
                                                </div>
                                            )}
                                            {formType === "worksheet" && (
                                                <div className="space-y-2">
                                                    {(() => {
                                                        const sub = getLiveSubmission(student.id, a.id);
                                                        return sub ? (
                                                            <>
                                                                <p className="text-sm font-black text-indigo-600">
                                                                    {t("classroomTableQuizScoreDisplay", {
                                                                        current: sub.score,
                                                                        max: a.maxScore,
                                                                    })}
                                                                </p>
                                                                <WorksheetSubmissionReviewDialog
                                                                    classId={classId}
                                                                    assignment={a}
                                                                    studentName={student.name}
                                                                    submission={sub}
                                                                    triggerClassName="h-10 min-h-[40px] rounded-xl"
                                                                    onSaved={(result) =>
                                                                        applyWorksheetReviewResult(student.id, a.id, result)
                                                                    }
                                                                />
                                                            </>
                                                        ) : (
                                                            <div className="flex flex-col items-center gap-2">
                                                                <p className="text-[11px] font-semibold text-slate-400">
                                                                    {t("classroomTableNotSubmitted")}
                                                                </p>
                                                            </div>
                                                        );
                                                    })()}
                                                </div>
                                            )}
                                        </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ))
                )}
                {viewMode === "full" && sortedStudents.length > 0 && assignments.length === 0 && (
                    <p className="rounded-xl border border-amber-100 bg-amber-50/50 py-6 text-center text-sm text-amber-900/80">{assignmentEmptyMessage ?? t("noAssignmentsYet")}</p>
                )}
            </div>

            {/* Desktop: wide table + horizontal scroll */}
            <div className="hidden min-h-0 flex-1 flex-col md:flex">
                <div className="h-full min-h-0 flex-1 overflow-auto">
                <Table>
                    <TableHeader className="bg-indigo-50 text-indigo-900 shadow-sm">
                        <TableRow>
                            <TableHead className="sticky left-0 top-0 z-40 w-[220px] min-w-[220px] border-r border-indigo-100 bg-indigo-50 pl-5 font-bold text-indigo-900 shadow-[8px_0_12px_-12px_rgba(15,23,42,0.2)]">{t("studentName")}</TableHead>
                            {viewMode !== "attendance" && <TableHead className="sticky top-0 z-30 w-[100px] border-r border-indigo-100 bg-indigo-50 text-center font-bold text-emerald-700">{t("classroomTableBehaviorShort")}</TableHead>}
                            {viewMode === "attendance" && <TableHead className="sticky top-0 z-30 min-w-[140px] border-r border-indigo-100 bg-indigo-50 py-3 text-center font-bold text-sky-700">{t("status")}</TableHead>}
                            {viewMode === "full" && <TableHead className="sticky top-0 z-30 w-[100px] border-r border-indigo-100 bg-indigo-50 text-center font-bold text-sky-700">{t("academicPointsColumnLabel")}</TableHead>}
                            {viewMode === "full" && assignments.map((a) => {
                                const formType = dbAssignmentTypeToFormType(a.type);
                                const dl = formatDeadlineDisplayTh(a.deadline);
                                const dlPast = isAssignmentDeadlinePast(a.deadline);
                                return (
                                <TableHead
                                    key={a.id}
                                    id={`assignment-col-${a.id}`}
                                    className={`sticky top-0 z-30 border-r border-indigo-100 bg-indigo-50 text-center text-indigo-900 ${formType === "checklist" ? "min-w-[160px]" : "min-w-[100px]"}`}
                                >
                                    <div className="flex flex-col items-center gap-0.5 px-0.5">
                                        <span className="font-bold text-indigo-900 leading-tight">{a.name}</span>
                                        {formType === "checklist" ? (
                                            <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full font-semibold">
                                                {t("classroomTableChecklistHeader", {
                                                    points: a.maxScore,
                                                    items: Array.isArray(a.checklists) ? a.checklists.length : 0,
                                                })}
                                            </span>
                                        ) : (
                                            <span className="text-[10px] text-slate-500">{t("maxScore", { score: a.maxScore })}</span>
                                        )}
                                        <span
                                            className={cn(
                                                "text-[9px] font-black uppercase tracking-wide rounded-full border px-1.5 py-0.5",
                                                assignmentTypeBadgeClassName(formType)
                                            )}
                                        >
                                            {assignmentFormTypeLabel(t, formType)}
                                        </span>
                                        {dl ? (
                                            <span
                                                className={cn(
                                                    "text-[9px] font-bold leading-tight text-center",
                                                    dlPast ? "text-red-600" : "text-amber-800"
                                                )}
                                            >
                                                {t("classroomTableDuePrefix")} {dl}
                                            </span>
                                        ) : null}
                                    </div>
                                </TableHead>
                                );
                            })}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sortedStudents.map((student, index) => (
                            <TableRow
                                key={student.id}
                                data-state={selectedStudentIds.includes(student.id) ? "selected" : undefined}
                                className="group h-16 even:bg-slate-50/80 hover:bg-indigo-50/50 data-[state=selected]:bg-indigo-50/70"
                            >
                                <TableCell 
                                        className={cn(
                                        "sticky left-0 z-20 w-[220px] min-w-[220px] border-r bg-white pl-5 transition-colors shadow-[8px_0_12px_-12px_rgba(15,23,42,0.45)] group-even:bg-slate-50/80 group-hover:bg-indigo-50",
                                        onStudentClick && "cursor-pointer hover:bg-indigo-50 active:bg-indigo-100",
                                        selectedStudentIds.includes(student.id) && "bg-indigo-50"
                                    )}
                                    role={onStudentClick ? "button" : undefined}
                                    tabIndex={onStudentClick ? 0 : undefined}
                                    aria-pressed={onStudentClick && isSelectMultiple ? selectedStudentIds.includes(student.id) : undefined}
                                    onClick={() => onStudentClick?.(student)}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault();
                                            onStudentClick?.(student);
                                        }
                                    }}
                                >
                                    <div className="flex items-center gap-2 relative">
                                        <div className={cn(
                                            "relative flex h-9 min-w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-indigo-200 bg-indigo-50 px-2 text-xs font-black tabular-nums text-indigo-700 shadow-sm",
                                            attendanceTableDimClass(normalizeAttendanceStatus(student.attendance)),
                                            attendanceTableBorderClass(normalizeAttendanceStatus(student.attendance))
                                        )}>
                                            <span aria-hidden="true">{formatStudentNumber(student.order, index)}</span>
                                            {attendanceOverlayClass(normalizeAttendanceStatus(student.attendance)) && (
                                                <div className={cn("absolute inset-0", attendanceOverlayClass(normalizeAttendanceStatus(student.attendance)))} />
                                            )}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className={cn(
                                                    "font-semibold text-slate-700 truncate",
                                                    attendanceNameStrikeDecorationClass(normalizeAttendanceStatus(student.attendance))
                                                )}>
                                                    {student.name}
                                                </span>
                                                {isAttendanceMode && normalizeAttendanceStatus(student.attendance) !== "PRESENT" && (
                                                    <span className={cn(
                                                        "text-[9px] font-black px-1.5 py-0.5 rounded-md text-white uppercase tracking-tighter",
                                                        attendanceBadgeClass(normalizeAttendanceStatus(student.attendance))
                                                    )}>
                                                        {t(attendanceLabelKey(normalizeAttendanceStatus(student.attendance)))}
                                                    </span>
                                                )}
                                            </div>
                                            {student.nickname && (
                                                <span className="text-[10px] text-slate-400 italic truncate font-medium">({student.nickname})</span>
                                            )}
                                        </div>
                                    </div>
                                </TableCell>
                                {viewMode !== "attendance" && <TableCell className="text-center font-bold text-emerald-600 border-r bg-emerald-50/30">
                                    {viewMode === "behavior" && onOpenBehaviorHistory ? (
                                        <button type="button" onClick={() => onOpenBehaviorHistory(student.id)} aria-label={`${t("tooltipOpenBehaviorHistory")}: ${student.name}`} className="inline-flex min-h-11 min-w-14 items-center justify-center gap-1 rounded-lg text-emerald-700 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                                            <History className="h-4 w-4" aria-hidden="true" />{student.behaviorPoints}
                                        </button>
                                    ) : student.behaviorPoints}
                                </TableCell>}
                                {viewMode === "attendance" && (
                                    <TableCell className="border-r bg-sky-50/30 text-center">{attendanceChoices(student, false)}</TableCell>
                                )}
                                {viewMode === "full" && <TableCell className="text-center font-bold text-blue-600 border-r bg-blue-50/30">
                                    {formatScore(calculateTotalAcademicPoints(student.id))}
                                </TableCell>}
                                {viewMode === "full" && assignments.map((a) => (
                                    <TableCell key={a.id} className="text-center p-1 border-r">
                                        {(dbAssignmentTypeToFormType(a.type) === "score" || dbAssignmentTypeToFormType(a.type) === "homework") && (
                                            (() => {
                                                const lineSubmission = parseStudentTextSubmissionContent(
                                                    getLiveSubmission(student.id, a.id)?.content
                                                );
                                                return (
                                                    <div className="flex flex-col items-center gap-1">
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            max={a.maxScore}
                                                            step={0.01}
                                                            inputMode="decimal"
                                                            className={`w-16 text-center h-8 mx-auto focus-visible:ring-indigo-500 font-medium ${scores[student.id]?.[a.id] > a.maxScore ? "border-red-500 ring-red-500" : ""}`}
                                                            value={scores[student.id]?.[a.id] ?? ""}
                                                            onChange={(e) => handleScoreChange(student.id, a.id, e.target.value, a.maxScore)}
                                                            onBlur={() => handleBlur(student.id, a.id)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === "Enter") e.currentTarget.blur();
                                                            }}
                                                        />
                                                        {lineSubmission && <span className="text-[10px] text-slate-500">{t("classroomReviewSubmitted")}</span>}
                                                    </div>
                                                );
                                            })()
                                        )}
                                        {dbAssignmentTypeToFormType(a.type) === "checklist" && (
                                            <div className="flex flex-col items-center gap-1.5 py-1 px-2">
                                                {/* Summary badge */}
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                    checklistCheckedScore(scores[student.id]?.[a.id] ?? 0, a.checklists ?? []) === a.maxScore
                                                        ? 'bg-emerald-100 text-emerald-700'
                                                        : 'bg-slate-100 text-slate-500'
                                                }`}>
                                                    {t("classroomTableChecklistScoreDisplay", {
                                                        current: checklistCheckedScore(scores[student.id]?.[a.id] ?? 0, a.checklists ?? []),
                                                        max: a.maxScore,
                                                    })}
                                                </span>
                                                {/* Checkbox grid */}
                                                <div className="flex flex-wrap gap-1 justify-center max-w-[140px]">
                                                    {(a.checklists ?? []).map((item, i) => {
                                                        const bitmask = scores[student.id]?.[a.id] ?? 0;
                                                        const isChecked = (bitmask & (1 << i)) !== 0;
                                                        const saving = savingChecklist === `${student.id}-${a.id}`;
                                                        const itemText = typeof item === 'object' ? item.text : item;
                                                        return (
                                                            <button
                                                                key={i}
                                                                title={itemText}
                                                                disabled={saving}
                                                                onClick={() => handleChecklistToggle(student.id, a, i)}
                                                                className={`w-7 h-7 rounded-md border-2 flex items-center justify-center transition-all focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
                                                                    isChecked
                                                                        ? 'bg-emerald-500 border-emerald-600 text-white shadow-sm'
                                                                        : 'bg-white border-slate-200 text-transparent hover:border-emerald-300 hover:bg-emerald-50'
                                                                } ${saving ? 'opacity-50 cursor-wait' : 'cursor-pointer hover:scale-110'}`}
                                                            >
                                                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                        {dbAssignmentTypeToFormType(a.type) === "quiz" && (
                                            (() => {
                                                const sub = getLiveSubmission(student.id, a.id);
                                                const flagged =
                                                    sub &&
                                                    shouldFlagIntegrityForTeacher(sub.cheatingLogs);
                                                const quizDone =
                                                    sub &&
                                                    isQuizSubmissionCompleted({
                                                        score: sub.score,
                                                        attemptStartedAt: sub.attemptStartedAt,
                                                        quizCompletedAt: sub.quizCompletedAt,
                                                    });
                                                return (
                                                    <div className="flex flex-col items-center gap-0.5 px-1 py-0.5">
                                                        {sub && quizDone ? (
                                                            <>
                                                                <span className="flex items-center gap-0.5">
                                                                    <span className="text-sm font-black text-indigo-600">
                                                                        {sub.score}
                                                                    </span>
                                                                    {flagged ? (
                                                                        <span title={t("classroomTableIntegrityTooltip")}>
                                                                            <AlertTriangle
                                                                                className="h-3.5 w-3.5 text-amber-600"
                                                                                aria-label={t("classroomTableIntegrityShort")}
                                                                            />
                                                                        </span>
                                                                    ) : null}
                                                                </span>
                                                                <span className="text-[9px] text-slate-400">
                                                                    / {a.maxScore}
                                                                </span>
                                                                <QuizAllowRetakeButton
                                                                    classId={classId}
                                                                    assignmentId={a.id}
                                                                    studentId={student.id}
                                                                    onRetakeGranted={() => {
                                                                        setSubmissionMap((prev) => {
                                                                            const next = {
                                                                                ...prev,
                                                                                [student.id]: { ...(prev[student.id] ?? {}) },
                                                                            };
                                                                            delete next[student.id][a.id];
                                                                            return next;
                                                                        });
                                                                        setScores((prev) => ({
                                                                            ...prev,
                                                                            [student.id]: {
                                                                                ...(prev[student.id] ?? {}),
                                                                                [a.id]: 0,
                                                                            },
                                                                        }));
                                                                    }}
                                                                    className="mt-1 h-7 rounded-md px-2 text-[9px]"
                                                                />
                                                            </>
                                                        ) : sub ? (
                                                            <span className="text-[10px] font-semibold text-amber-700">
                                                                {t("classroomTableQuizInProgress")}
                                                            </span>
                                                        ) : (
                                                            <div className="flex flex-col items-center gap-1 py-1">
                                                                <span className="text-[10px] font-semibold text-slate-400">
                                                                    {t("classroomTableNotSubmitted")}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()
                                        )}
                                        {dbAssignmentTypeToFormType(a.type) === "worksheet" && (
                                            (() => {
                                                const sub = getLiveSubmission(student.id, a.id);
                                                return sub ? (
                                                    <div className="flex flex-col items-center gap-1 px-1 py-1.5">
                                                        <span className="text-sm font-black text-indigo-600">
                                                            {sub.score}
                                                        </span>
                                                        <span className="text-[9px] text-slate-400">
                                                            / {a.maxScore}
                                                        </span>
                                                        <WorksheetSubmissionReviewDialog
                                                            classId={classId}
                                                            assignment={a}
                                                            studentName={student.name}
                                                            submission={sub}
                                                            triggerClassName="h-7 rounded-md px-2 text-[10px]"
                                                            onSaved={(result) =>
                                                                applyWorksheetReviewResult(student.id, a.id, result)
                                                            }
                                                        />
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col items-center gap-1 py-1">
                                                        <span className="text-[10px] font-semibold text-slate-400">
                                                            {t("classroomTableNotSubmitted")}
                                                        </span>
                                                    </div>
                                                );
                                            })()
                                        )}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                        {students.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={viewMode === "full" ? assignments.length + 3 : 2} className="text-center p-12 text-slate-500">
                                    {t("noStudentsYet")}
                                </TableCell>
                            </TableRow>
                        )}
                        {viewMode === "full" && students.length > 0 && assignments.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={3} className="text-center py-8 text-slate-500 italic bg-yellow-50/30">
                                    {t("noAssignmentsYet")}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
                </div>
            </div>
        </div>}
        </div>
    );
}
