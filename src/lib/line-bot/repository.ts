import type { LineBotGroup } from "@prisma/client";
import { db, getOptionalDbModel } from "@/lib/db";
import type {
    ClassroomReminderSummary,
    LineCreatedAssignment,
    LineMyWorkSummary,
    LineMyProgressSummary,
    LineStudentBindingSuccess,
    LineTextSubmission,
} from "@/lib/line-bot/commands";
import { createMissingStudentNameResolver } from "@/lib/line-bot/missing-student-names";
import { getLineGroupMemberDisplayName } from "@/lib/line-bot/client";
import { getLineAppUrl } from "@/lib/line-bot/config";
import { gradeLineTextSubmissionWithAi, type LineAiPreliminaryGradeResult } from "@/lib/line-bot/ai-grading";
import { sendNotification } from "@/lib/notifications";
import { canUseLineFeature, getLineCreatedAssignmentMonthlyLimit } from "@/lib/line-bot/plan-access";
import {
    buildLineSubmissionContent,
    getLineAssignmentShortCode,
    matchesLineAssignmentRef,
    parseLineTextSubmissionContent,
} from "@/lib/line-bot/submission-content";

export async function upsertLineBotGroup(lineGroupId: string, name?: string | null): Promise<LineBotGroup> {
    return db.lineBotGroup.upsert({
        where: { lineGroupId },
        create: { lineGroupId, name: name ?? undefined, classroomId: null },
        update: {
            isActive: true,
            ...(name ? { name } : {}),
        },
    });
}

export async function deactivateLineBotGroup(lineGroupId: string): Promise<{ classroomId: string | null } | null> {
    return db.$transaction(async (tx) => {
        const group = await tx.lineBotGroup.findUnique({
            where: { lineGroupId },
            select: { classroomId: true },
        });
        if (!group) return null;

        const txModels = tx as unknown as Record<string, unknown>;
        const bindingModel = txModels.lineStudentBinding as
            | { deleteMany?: (input: { where: { lineGroupId: string } }) => Promise<unknown> }
            | undefined;
        if (typeof bindingModel?.deleteMany === "function") {
            await bindingModel.deleteMany({ where: { lineGroupId } });
        }

        await tx.lineBotGroup.updateMany({
            where: { lineGroupId },
            data: { isActive: false, classroomId: null },
        });

        return { classroomId: group.classroomId };
    });
}

export type BindLineGroupToClassroomResult =
    | { ok: true; classroomName: string }
    | { ok: false; reason: "CLASSROOM_NOT_FOUND" | "ALREADY_BOUND" | "CLASSROOM_ALREADY_HAS_GROUP"; classroomName?: string };

export async function bindLineGroupToClassroom(input: {
    lineGroupId: string;
    classroomId: string;
}): Promise<BindLineGroupToClassroomResult> {
    const classroom = await db.classroom.findUnique({
        where: { id: input.classroomId },
        select: { id: true, name: true },
    });
    if (!classroom) {
        return { ok: false, reason: "CLASSROOM_NOT_FOUND" };
    }

    const existingClassroomGroup = await db.lineBotGroup.findFirst({
        where: { classroomId: classroom.id, isActive: true },
        select: { lineGroupId: true },
    });
    if (existingClassroomGroup && existingClassroomGroup.lineGroupId !== input.lineGroupId) {
        return { ok: false, reason: "CLASSROOM_ALREADY_HAS_GROUP", classroomName: classroom.name };
    }

    let group = await db.lineBotGroup.findUnique({
        where: { lineGroupId: input.lineGroupId },
        select: { id: true, classroomId: true, classroom: { select: { name: true } } },
    });

    if (!group) {
        try {
            await db.lineBotGroup.create({
                data: { lineGroupId: input.lineGroupId, classroomId: classroom.id },
            });
            return { ok: true, classroomName: classroom.name };
        } catch {
            // A LINE join event or another bind may have created the unique group row concurrently.
            group = await db.lineBotGroup.findUnique({
                where: { lineGroupId: input.lineGroupId },
                select: { id: true, classroomId: true, classroom: { select: { name: true } } },
            });
            if (!group) throw new Error("LINE group could not be registered");
        }
    }

    if (group.classroomId === classroom.id) {
        await db.lineBotGroup.updateMany({ where: { id: group.id }, data: { isActive: true } });
        return { ok: true, classroomName: classroom.name };
    }
    if (group.classroomId) {
        return {
            ok: false,
            reason: "ALREADY_BOUND",
            classroomName: group.classroom?.name ?? "ห้องเรียนอื่น",
        };
    }

    const claimed = await db.lineBotGroup.updateMany({
        where: {
            id: group.id,
            OR: [{ classroomId: null }, { classroomId: { isSet: false } }],
        },
        data: { classroomId: classroom.id, isActive: true },
    });
    if (claimed.count > 0) return { ok: true, classroomName: classroom.name };

    // Resolve a concurrent claim without silently transferring the group.
    group = await db.lineBotGroup.findUnique({
        where: { lineGroupId: input.lineGroupId },
        select: { id: true, classroomId: true, classroom: { select: { name: true } } },
    });
    if (group?.classroomId === classroom.id) return { ok: true, classroomName: classroom.name };
    if (group?.classroomId) {
        return {
            ok: false,
            reason: "ALREADY_BOUND",
            classroomName: group.classroom?.name ?? "ห้องเรียนอื่น",
        };
    }

    return { ok: false, reason: "CLASSROOM_NOT_FOUND" };
}

export async function getClassroomReminderSummaryForLineGroup(
    lineGroupId: string
): Promise<ClassroomReminderSummary | null> {
    const group = await db.lineBotGroup.findUnique({
        where: { lineGroupId },
        select: { classroomId: true },
    });
    if (!group?.classroomId) return null;

    const classroom = await db.classroom.findUnique({
        where: { id: group.classroomId },
        select: {
            id: true,
            name: true,
            students: { select: { id: true, name: true } },
            assignments: {
                where: { visible: true },
                select: {
                    id: true,
                    name: true,
                    type: true,
                    deadline: true,
                    submissions: { select: { studentId: true } },
                },
            },
        },
    });
    if (!classroom) return null;

    const now = new Date();
    const soonHorizon = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const studentCount = classroom.students.length;

    const assignments = classroom.assignments
        .map((assignment) => {
            const submitted = new Set(assignment.submissions.map((submission) => submission.studentId));
            const missing = classroom.students.filter((student) => !submitted.has(student.id));
            const deadline = assignment.deadline ?? null;
            const overdue = Boolean(deadline && deadline < now);
            const dueSoon = Boolean(deadline && deadline >= now && deadline <= soonHorizon);
            return {
                assignmentId: assignment.id,
                name: assignment.name,
                type: assignment.type,
                deadline,
                missingSubmissions: missing.length,
                overdue,
                dueSoon,
                missingStudentList: missing.map((student) => ({ id: student.id, name: student.name })),
            };
        })
        .filter((assignment) => assignment.missingSubmissions > 0 || assignment.overdue || assignment.dueSoon)
        .sort((a, b) => {
            const ao = a.overdue ? 0 : 1;
            const bo = b.overdue ? 0 : 1;
            if (ao !== bo) return ao - bo;
            if (a.missingSubmissions !== b.missingSubmissions) {
                return b.missingSubmissions - a.missingSubmissions;
            }
            return (a.deadline?.getTime() ?? Number.POSITIVE_INFINITY) - (b.deadline?.getTime() ?? Number.POSITIVE_INFINITY);
        });

    const resolveMissingNames = await createMissingStudentNameResolver({
        lineGroupId,
        classroomId: classroom.id,
    });
    const assignmentsWithNames = await Promise.all(
        assignments.map(async ({ missingStudentList, ...assignment }) => ({
            ...assignment,
            missingStudents: await resolveMissingNames(missingStudentList),
        }))
    );

    return {
        classroomName: classroom.name,
        studentCount,
        assignments: assignmentsWithNames,
        totals: {
            visibleAssignments: classroom.assignments.length,
            overdueAssignments: assignments.filter((assignment) => assignment.overdue).length,
            dueSoonAssignments: assignments.filter((assignment) => assignment.dueSoon).length,
            missingSubmissionSlots: assignments.reduce((sum, assignment) => sum + assignment.missingSubmissions, 0),
        },
    };
}

export type CreateLineAssignmentResult =
    | { ok: true; assignment: LineCreatedAssignment }
    | { ok: false; reason: "UNBOUND" | "INVALID_DEADLINE" | "PLAN_LIMIT" };

export type SubmitLineTextAssignmentResult =
    | { ok: true; submission: LineTextSubmission }
    | { ok: false; reason: "UNBOUND" | "NOT_FOUND" | "UNSUPPORTED_ASSIGNMENT" | "PLAN_LIMIT" | "AMBIGUOUS" | "LOCKED" | "CONFLICT" };

export type BindLineStudentResult =
    | { ok: true; binding: LineStudentBindingSuccess }
    | { ok: false; reason: "UNBOUND" | "NOT_FOUND" | "MODEL_UNAVAILABLE" };

export type GetLineMyWorkResult =
    | { ok: true; summary: LineMyWorkSummary }
    | { ok: false; reason: "UNBOUND" | "NOT_BOUND" | "MODEL_UNAVAILABLE" };

export type GetLinkedLineMyWorkResult =
    | { ok: true; summaries: LineMyWorkSummary[] }
    | { ok: false; reason: "NOT_BOUND" };

export type GetLinkedLineMyProgressResult =
    | { ok: true; summaries: LineMyProgressSummary[] }
    | { ok: false; reason: "NOT_BOUND" };

type LineStudentBindingModel = {
    upsert(input: {
        where: { lineUserId_classroomId: { lineUserId: string; classroomId: string } };
        create: {
            lineUserId: string;
            lineGroupId: string;
            classroomId: string;
            studentId: string;
            studentLoginCode: string;
            lineDisplayName?: string | null;
        };
        update: {
            lineGroupId: string;
            studentId: string;
            studentLoginCode: string;
            lineDisplayName?: string | null;
        };
    }): Promise<unknown>;
    findUnique(input: {
        where: { lineUserId_classroomId: { lineUserId: string; classroomId: string } };
        select: { studentId: true };
    }): Promise<{ studentId: string } | null>;
};

export async function createAssignmentForLineGroup(input: {
    lineGroupId: string;
    name: string;
    deadlineText: string | null;
    now?: Date;
}): Promise<CreateLineAssignmentResult> {
    const now = input.now ?? new Date();
    const group = await db.lineBotGroup.findUnique({
        where: { lineGroupId: input.lineGroupId },
        select: { classroomId: true },
    });
    if (!group?.classroomId) {
        return { ok: false, reason: "UNBOUND" };
    }

    const deadline = parseLineAssignmentDeadline(input.deadlineText, now);
    if (!deadline.ok) {
        return { ok: false, reason: "INVALID_DEADLINE" };
    }

    const classroom = await db.classroom.findUnique({
        where: { id: group.classroomId },
        select: {
            id: true,
            name: true,
            teacher: {
                select: {
                    role: true,
                    plan: true,
                    planStatus: true,
                    planExpiry: true,
                },
            },
            assignments: { select: { id: true } },
            students: { select: { id: true, loginCode: true } },
        },
    });
    if (!classroom) {
        return { ok: false, reason: "UNBOUND" };
    }

    const monthlyLimit = getLineCreatedAssignmentMonthlyLimit(classroom.teacher);
    if (Number.isFinite(monthlyLimit)) {
        const monthStart = new Date(now);
        monthStart.setUTCDate(1);
        monthStart.setUTCHours(0, 0, 0, 0);
        const createdThisMonth = await db.assignment.count({
            where: {
                classId: classroom.id,
                createdAt: { gte: monthStart },
                description: "Created from LINE by Nong Gring",
            },
        });
        if (createdThisMonth >= monthlyLimit) {
            return { ok: false, reason: "PLAN_LIMIT" };
        }
    }

    const assignment = await db.assignment.create({
        data: {
            classId: classroom.id,
            name: input.name,
            description: "Created from LINE by Nong Gring",
            maxScore: 10,
            type: "score",
            checklists: [],
            passScore: null,
            deadline: deadline.value,
            order: classroom.assignments.length,
            visible: true,
        },
    });

    const dueStr = assignment.deadline
        ? assignment.deadline.toLocaleString("th-TH", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Bangkok",
          })
        : null;

    await Promise.all(
        classroom.students.map((student) =>
            sendNotification({
                studentId: student.id,
                type: "ASSIGNMENT",
                link: "/student",
                i18n: dueStr
                    ? {
                          titleKey: "notifNewAssignmentTitle",
                          messageKey: "notifNewAssignmentBodyDue",
                          params: { name: assignment.name, due: dueStr },
                      }
                    : {
                          titleKey: "notifNewAssignmentTitle",
                          messageKey: "notifNewAssignmentBody",
                          params: { name: assignment.name },
                      },
            })
        )
    );

    return {
        ok: true,
        assignment: {
            id: assignment.id,
            name: assignment.name,
            classroomName: classroom.name,
            deadline: assignment.deadline,
        },
    };
}

export async function submitTextAssignmentForLinkedLineAccount(input: {
    lineUserId: string;
    assignmentRef: string;
    content: string;
}): Promise<SubmitLineTextAssignmentResult> {
    const links = await db.lineStudentAccountLink.findMany({
        where: { lineUserId: input.lineUserId },
        select: {
            classroomId: true,
            studentId: true,
        },
        orderBy: { createdAt: "desc" },
    });

    if (links.length === 0) {
        return { ok: false, reason: "UNBOUND" };
    }

    const candidates = (
        await Promise.all(
            links.map(async (link) => {
                const [classroom, student] = await Promise.all([
                    db.classroom.findUnique({
                        where: { id: link.classroomId },
                        select: {
                            id: true,
                            name: true,
                            teacher: {
                                select: {
                                    role: true,
                                    plan: true,
                                    planStatus: true,
                                    planExpiry: true,
                                },
                            },
                            assignments: {
                                where: { visible: true },
                                select: {
                                    id: true,
                                    name: true,
                                    description: true,
                                    type: true,
                                    maxScore: true,
                                    gradingRubric: true,
                                    order: true,
                                    deadline: true,
                                },
                            },
                        },
                    }),
                    db.student.findUnique({
                        where: { id: link.studentId },
                        select: { id: true, classId: true },
                    }),
                ]);

                if (!classroom || !student || student.classId !== classroom.id) return null;
                if (!canUseLineFeature(classroom.teacher, "lineSubmission")) {
                    return { status: "plan_limit" as const };
                }
                const assignment = resolveLineAssignmentRef(classroom.assignments, input.assignmentRef);
                if (assignment.status !== "ok") return assignment;
                return {
                    status: "ok" as const,
                    classroom,
                    student,
                    assignment: assignment.assignment,
                };
            })
        )
    ).filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null);

    if (candidates.some((candidate) => candidate.status === "plan_limit")) {
        return { ok: false, reason: "PLAN_LIMIT" };
    }

    const matched = candidates.filter((candidate) => candidate.status === "ok");
    if (matched.length === 0) {
        return candidates.some((candidate) => candidate.status === "ambiguous")
            ? { ok: false, reason: "AMBIGUOUS" }
            : { ok: false, reason: "NOT_FOUND" };
    }
    if (matched.length > 1) {
        return { ok: false, reason: "AMBIGUOUS" };
    }

    return submitResolvedLineTextAssignment({
        classroom: matched[0].classroom,
        student: matched[0].student,
        assignment: matched[0].assignment,
        content: input.content,
        actorLineUserId: input.lineUserId,
    });
}

async function submitResolvedLineTextAssignment(input: {
    classroom: {
        id: string;
        name: string;
        teacher: {
            role: string;
            plan: string | null;
            planStatus: string | null;
            planExpiry: Date | null;
        };
    };
    student: { id: string };
    assignment: {
        id: string;
        name: string;
        description: string | null;
        type: string;
        maxScore: number;
        gradingRubric?: unknown;
        deadline?: Date | null;
    };
    content: string;
    actorLineUserId: string;
}): Promise<SubmitLineTextAssignmentResult> {
    const assignmentType = input.assignment.type.toLowerCase();
    if (assignmentType === "quiz" || assignmentType === "worksheet") {
        return { ok: false, reason: "UNSUPPORTED_ASSIGNMENT" };
    }
    if (input.assignment.deadline && input.assignment.deadline.getTime() <= Date.now()) {
        return { ok: false, reason: "LOCKED" };
    }

    const existing = await db.assignmentSubmission.findUnique({
        where: {
            studentId_assignmentId: {
                studentId: input.student.id,
                assignmentId: input.assignment.id,
            },
        },
        select: { id: true, score: true, content: true, updatedAt: true },
    });

    const aiPreliminaryGrade = canUseLineFeature(input.classroom.teacher, "lineAiPreliminaryGrading")
        ? await gradeLineTextSubmissionWithAi({
            assignmentName: input.assignment.name,
            assignmentDescription: input.assignment.description,
            maxScore: input.assignment.maxScore,
            studentAnswer: input.content,
            rubric: input.assignment.gradingRubric as { version: number; criteria: Array<{ title: string; description: string; points: number }> } | null,
        })
        : ({ status: "unavailable", reason: "plan_limit" } as LineAiPreliminaryGradeResult);
    const previous = parseLineTextSubmissionContent(existing?.content);
    const teacherHasReviewed = Boolean(previous?.teacherReview || previous?.aiPreliminaryReview || (existing && existing.score !== 0));
    const submissionState = existing ? (teacherHasReviewed ? "needs_review" : "resubmitted") : "submitted";
    const revision = (previous?.revisions?.at(-1)?.revision ?? (existing ? 1 : 0)) + 1;
    const submittedAt = new Date();
    const score = teacherHasReviewed && existing ? existing.score : 0;
    const storedContent = buildLineSubmissionContent(input.content, aiPreliminaryGrade, {
        revision,
        state: submissionState,
        submittedAt: submittedAt.toISOString(),
        actorLineUserId: input.actorLineUserId,
        linkedStudentId: input.student.id,
    }, existing?.content);

    if (!existing) {
        try {
            await db.assignmentSubmission.create({
                data: {
                    studentId: input.student.id,
                    assignmentId: input.assignment.id,
                    score,
                    content: storedContent,
                    gradingRubricSnapshot: input.assignment.gradingRubric ?? null,
                    cheatingLogs: [],
                    submittedAt,
                },
            });
        } catch (error) {
            if (isUniqueConstraintError(error)) return { ok: false, reason: "CONFLICT" };
            throw error;
        }
    } else {
        const updated = await db.assignmentSubmission.updateMany({
            where: { id: existing.id, updatedAt: existing.updatedAt },
            data: { score, content: storedContent, submittedAt, gradingRubricSnapshot: input.assignment.gradingRubric ?? null },
        });
        if (updated.count !== 1) return { ok: false, reason: "CONFLICT" };
    }

    const aiPreliminaryScore =
        aiPreliminaryGrade.status === "graded"
            ? {
                suggestedScore: aiPreliminaryGrade.suggestedScore,
                maxScore: aiPreliminaryGrade.maxScore,
                confidence: aiPreliminaryGrade.confidence,
            }
            : null;
    return {
        ok: true,
        submission: {
            assignmentName: input.assignment.name,
            classroomName: input.classroom.name,
            replacedPreviousSubmission: Boolean(existing),
            studentId: input.student.id,
            revision,
            submissionState,
            aiPreliminaryScore,
        },
    };
}
function isUniqueConstraintError(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}

function resolveLineAssignmentRef<T extends { id: string; name: string; order?: number | null }>(
    assignments: T[],
    rawRef: string
): { status: "ok"; assignment: T } | { status: "not_found" } | { status: "ambiguous" } {
    const matches = assignments.filter((assignment) => matchesLineAssignmentRef(assignment, rawRef));
    if (matches.length === 0) return { status: "not_found" };
    if (matches.length > 1) return { status: "ambiguous" };
    return { status: "ok", assignment: matches[0] };
}

export async function bindLineStudentToStudentCode(input: {
    lineGroupId: string;
    lineUserId: string;
    studentCode: string;
}): Promise<BindLineStudentResult> {
    const bindingModel = getOptionalDbModel<LineStudentBindingModel>("lineStudentBinding");
    if (!bindingModel) return { ok: false, reason: "MODEL_UNAVAILABLE" };

    const group = await db.lineBotGroup.findUnique({
        where: { lineGroupId: input.lineGroupId },
        select: {
            classroomId: true,
            classroom: {
                select: {
                    id: true,
                    name: true,
                    students: {
                        select: {
                            id: true,
                            name: true,
                            loginCode: true,
                        },
                    },
                },
            },
        },
    });

    if (!group?.classroomId || !group.classroom) {
        return { ok: false, reason: "UNBOUND" };
    }

    const student = group.classroom.students.find(
        (item) => item.loginCode.toLowerCase() === input.studentCode.trim().toLowerCase()
    );
    if (!student) {
        return { ok: false, reason: "NOT_FOUND" };
    }

    const lineDisplayName = await getLineGroupMemberDisplayName(input.lineGroupId, input.lineUserId);

    await bindingModel.upsert({
        where: {
            lineUserId_classroomId: {
                lineUserId: input.lineUserId,
                classroomId: group.classroom.id,
            },
        },
        create: {
            lineUserId: input.lineUserId,
            lineGroupId: input.lineGroupId,
            classroomId: group.classroom.id,
            studentId: student.id,
            studentLoginCode: student.loginCode,
            lineDisplayName,
        },
        update: {
            lineGroupId: input.lineGroupId,
            studentId: student.id,
            studentLoginCode: student.loginCode,
            // Only overwrite when we successfully fetched a fresh name.
            ...(lineDisplayName ? { lineDisplayName } : {}),
        },
    });

    return {
        ok: true,
        binding: {
            classroomName: group.classroom.name,
            studentName: student.name,
        },
    };
}

export async function getLineMyWorkSummary(input: {
    lineGroupId: string;
    lineUserId: string;
}): Promise<GetLineMyWorkResult> {
    const bindingModel = getOptionalDbModel<LineStudentBindingModel>("lineStudentBinding");
    if (!bindingModel) return { ok: false, reason: "MODEL_UNAVAILABLE" };

    const group = await db.lineBotGroup.findUnique({
        where: { lineGroupId: input.lineGroupId },
        select: {
            classroomId: true,
            classroom: {
                select: {
                    id: true,
                    name: true,
                    assignments: {
                        where: { visible: true },
                        select: {
                            id: true,
                            name: true,
                            deadline: true,
                            order: true,
                            type: true,
                        },
                    },
                },
            },
        },
    });
    if (!group?.classroomId || !group.classroom) {
        return { ok: false, reason: "UNBOUND" };
    }

    const binding = await bindingModel.findUnique({
        where: {
            lineUserId_classroomId: {
                lineUserId: input.lineUserId,
                classroomId: group.classroom.id,
            },
        },
        select: { studentId: true },
    });
    if (!binding) {
        return { ok: false, reason: "NOT_BOUND" };
    }

    const student = await db.student.findUnique({
        where: { id: binding.studentId },
        select: {
            id: true,
            name: true,
            loginCode: true,
            submissions: {
                select: {
                    assignmentId: true,
                },
            },
        },
    });
    if (!student) {
        return { ok: false, reason: "NOT_BOUND" };
    }

    const submitted = new Set(student.submissions.map((submission) => submission.assignmentId));
    const items = group.classroom.assignments
        .filter((assignment) => !submitted.has(assignment.id))
        .sort((a, b) => (a.deadline?.getTime() ?? Number.POSITIVE_INFINITY) - (b.deadline?.getTime() ?? Number.POSITIVE_INFINITY))
        .slice(0, 8)
        .map((assignment) => ({
            assignmentId: assignment.id,
            assignmentCode: getLineAssignmentShortCode(assignment),
            assignmentName: `${getLineAssignmentShortCode(assignment)} · ${assignment.name}`,
            deadline: assignment.deadline,
            submissionUrl: getStudentAssignmentUrl(student.loginCode, assignment.id, assignment.type),
        }));

    return {
        ok: true,
        summary: {
            classroomName: group.classroom.name,
            studentName: student.name,
            studentUrl: getStudentDashboardUrl(student.loginCode),
            items,
        },
    };
}

export async function getLineMyWorkSummariesForLinkedAccount(input: {
    lineUserId: string;
}): Promise<GetLinkedLineMyWorkResult> {
    const links = await db.lineStudentAccountLink.findMany({
        where: { lineUserId: input.lineUserId },
        select: {
            classroomId: true,
            studentId: true,
        },
        orderBy: { createdAt: "desc" },
    });

    if (links.length === 0) {
        return { ok: false, reason: "NOT_BOUND" };
    }

    const summaries = (
        await Promise.all(
            links.map(async (link): Promise<LineMyWorkSummary | null> => {
                const [classroom, student] = await Promise.all([
                    db.classroom.findUnique({
                        where: { id: link.classroomId },
                        select: {
                            id: true,
                            name: true,
                            assignments: {
                                where: { visible: true },
                                select: {
                                    id: true,
                                    name: true,
                                    deadline: true,
                                    order: true,
                                    type: true,
                                },
                            },
                        },
                    }),
                    db.student.findUnique({
                        where: { id: link.studentId },
                        select: {
                            id: true,
                            name: true,
                            loginCode: true,
                            submissions: {
                                select: {
                                    assignmentId: true,
                                },
                            },
                        },
                    }),
                ]);

                if (!classroom || !student) return null;

                const submitted = new Set(student.submissions.map((submission) => submission.assignmentId));
                const items = classroom.assignments
                    .filter((assignment) => !submitted.has(assignment.id))
                    .sort(
                        (a, b) =>
                            (a.deadline?.getTime() ?? Number.POSITIVE_INFINITY) -
                            (b.deadline?.getTime() ?? Number.POSITIVE_INFINITY)
                    )
                    .slice(0, 8)
                    .map((assignment) => ({
                        assignmentId: assignment.id,
                        assignmentCode: getLineAssignmentShortCode(assignment),
                        assignmentName: `${getLineAssignmentShortCode(assignment)} · ${assignment.name}`,
                        deadline: assignment.deadline,
                        submissionUrl: getStudentAssignmentUrl(student.loginCode, assignment.id, assignment.type),
                    }));

                return {
                    classroomName: classroom.name,
                    studentName: student.name,
                    studentUrl: getStudentDashboardUrl(student.loginCode),
                    items,
                };
            })
        )
    ).filter((summary): summary is LineMyWorkSummary => summary !== null);

    return { ok: true, summaries };
}

export async function getLineMyProgressSummariesForLinkedAccount(input: {
    lineUserId: string;
}): Promise<GetLinkedLineMyProgressResult> {
    const links = await db.lineStudentAccountLink.findMany({
        where: { lineUserId: input.lineUserId },
        select: {
            classroomId: true,
            studentId: true,
        },
        orderBy: { createdAt: "desc" },
    });

    if (links.length === 0) {
        return { ok: false, reason: "NOT_BOUND" };
    }

    return {
        ok: true,
        summaries: await buildProgressSummaries(links),
    };
}

async function buildProgressSummaries(
    links: Array<{ classroomId: string; studentId: string }>
): Promise<LineMyProgressSummary[]> {
    return (
        await Promise.all(
            links.map(async (link) => {
                const [classroom, student] = await Promise.all([
                    db.classroom.findUnique({
                        where: { id: link.classroomId },
                        select: {
                            id: true,
                            name: true,
                            assignments: {
                                where: { visible: true },
                                select: {
                                    id: true,
                                    name: true,
                                    maxScore: true,
                                },
                            },
                        },
                    }),
                    db.student.findUnique({
                        where: { id: link.studentId },
                        select: {
                            id: true,
                            name: true,
                            loginCode: true,
                            submissions: {
                                select: {
                                    assignmentId: true,
                                    score: true,
                                    submittedAt: true,
                                },
                            },
                        },
                    }),
                ]);

                if (!classroom || !student) return null;

                const assignmentById = new Map(classroom.assignments.map((assignment) => [assignment.id, assignment]));
                const submitted = student.submissions
                    .map((submission) => {
                        const assignment = assignmentById.get(submission.assignmentId);
                        if (!assignment) return null;
                        return {
                            assignmentName: assignment.name,
                            score: submission.score,
                            maxScore: assignment.maxScore,
                            submittedAt: submission.submittedAt,
                        };
                    })
                    .filter((item): item is NonNullable<typeof item> => item !== null)
                    .sort(
                        (a, b) =>
                            (b.submittedAt?.getTime() ?? 0) -
                            (a.submittedAt?.getTime() ?? 0)
                    );

                return {
                    classroomName: classroom.name,
                    studentName: student.name,
                    studentUrl: getStudentDashboardUrl(student.loginCode),
                    submitted,
                };
            })
        )
    ).filter((summary): summary is NonNullable<typeof summary> => summary !== null);
}

function getStudentDashboardUrl(loginCode: string | null | undefined): string | null {
    const appUrl = getLineAppUrl()?.replace(/\/$/, "");
    if (!appUrl || !loginCode) return null;
    return `${appUrl}/student`;
}

function getStudentAssignmentUrl(
    loginCode: string | null | undefined,
    assignmentId: string,
    assignmentType: string
): string | null {
    const appUrl = getLineAppUrl()?.replace(/\/$/, "");
    if (!appUrl || !loginCode) return null;
    const type = assignmentType.toLowerCase();
    const path = type === "quiz"
        ? `/student/access/quiz/${assignmentId}`
        : type === "worksheet"
          ? `/student/access/worksheet/${assignmentId}`
          : `/student/access/assignments/${assignmentId}`;
    return `${appUrl}${path}`;
}

function parseLineAssignmentDeadline(
    rawText: string | null,
    now: Date
): { ok: true; value: Date | null } | { ok: false } {
    if (rawText === null) return { ok: true, value: null };

    const text = rawText.trim().toLowerCase();
    if (!text || text === "none" || text === "no due" || text === "ไม่มีกำหนดส่ง") {
        return { ok: true, value: null };
    }

    const today = getBangkokDateParts(now);
    if (text === "today" || text === "วันนี้") {
        return { ok: true, value: bangkokEndOfDay(today.year, today.month, today.day) };
    }

    if (text === "tomorrow" || text === "พรุ่งนี้") {
        const next = new Date(Date.UTC(today.year, today.month - 1, today.day + 1, 12));
        const parts = getBangkokDateParts(next);
        return { ok: true, value: bangkokEndOfDay(parts.year, parts.month, parts.day) };
    }

    const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) {
        return buildBangkokDeadline(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    }

    const slash = text.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
    if (slash) {
        return buildBangkokDeadline(
            slash[3] ? Number(slash[3]) : today.year,
            Number(slash[2]),
            Number(slash[1])
        );
    }

    const thaiMonth = text.match(/^(\d{1,2})\s*(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)(?:\s*(\d{4}))?$/);
    if (thaiMonth) {
        const month = THAI_MONTHS[thaiMonth[2]];
        const year = thaiMonth[3] ? normalizeThaiYear(Number(thaiMonth[3])) : today.year;
        return buildBangkokDeadline(year, month, Number(thaiMonth[1]));
    }

    return { ok: false };
}

const THAI_MONTHS: Record<string, number> = {
    "ม.ค.": 1,
    "ก.พ.": 2,
    "มี.ค.": 3,
    "เม.ย.": 4,
    "พ.ค.": 5,
    "มิ.ย.": 6,
    "ก.ค.": 7,
    "ส.ค.": 8,
    "ก.ย.": 9,
    "ต.ค.": 10,
    "พ.ย.": 11,
    "ธ.ค.": 12,
};

function normalizeThaiYear(year: number): number {
    return year > 2400 ? year - 543 : year;
}

function buildBangkokDeadline(
    year: number,
    month: number,
    day: number
): { ok: true; value: Date } | { ok: false } {
    const normalizedYear = normalizeThaiYear(year);
    if (month < 1 || month > 12 || day < 1 || day > 31) return { ok: false };
    const value = bangkokEndOfDay(normalizedYear, month, day);
    const check = getBangkokDateParts(value);
    if (check.year !== normalizedYear || check.month !== month || check.day !== day) return { ok: false };
    return { ok: true, value };
}

function bangkokEndOfDay(year: number, month: number, day: number): Date {
    return new Date(Date.UTC(year, month - 1, day, 16, 59, 59, 999));
}

function getBangkokDateParts(date: Date): { year: number; month: number; day: number } {
    const bangkok = new Date(date.getTime() + 7 * 60 * 60 * 1000);
    return {
        year: bangkok.getUTCFullYear(),
        month: bangkok.getUTCMonth() + 1,
        day: bangkok.getUTCDate(),
    };
}
