import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { sendNotification } from "@/lib/notifications";
import { parseQuizReviewModeFromRequest } from "@/lib/quiz-review-policy";
import { sumWorksheetMaxScore } from "@/lib/worksheet-assignment";
import { validateWorksheetData } from "@/lib/worksheet-schema";
import {
    AUTH_REQUIRED_MESSAGE,
    FORBIDDEN_MESSAGE,
    INTERNAL_ERROR_MESSAGE,
    NOT_FOUND_MESSAGE,
    createAppErrorResponse,
} from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { normalizeQuizTimeLimitMinutes } from "@/lib/quiz-attempt";
import { syncTeachingMediaUsageForOwner } from "@/lib/actions/teaching-media-actions";
import { getTeachingMediaUsageReferences, normalizeTeachingMediaReferences } from "@/lib/teaching-media-reference";
import { parseClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";
import { parseGradingRubric } from "@/lib/grading-rubric";

type AssignmentChecklist = {
    text?: string;
    points?: number;
};

type AssignmentRequestBody = {
    name?: string;
    description?: string | null;
    maxScore?: number;
    type?: string;
    checklists?: AssignmentChecklist[];
    gradingRubric?: unknown;
    passScore?: number | null;
    deadline?: string | null;
    quizSetId?: string | null;
    quizData?: unknown;
    quizReviewMode?: string | null;
    timeLimitMinutes?: number | string | null;
    worksheetData?: unknown;
    mediaReferences?: unknown;
};

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await auth();
    const resolvedParams = await params;

    if (!session || !session.user || !session.user.id) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }

    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }

    try {
        const body = await req.json() as AssignmentRequestBody;
        const { name, description, maxScore, type, checklists, passScore, deadline, quizSetId } = body;

        if (!name) {
            return createAppErrorResponse("INVALID_PAYLOAD", "Name is required", 400);
        }

        const effectiveType = String(type || "score").toLowerCase();
        if (!["score", "standard", "checklist", "homework"].includes(effectiveType)) {
            return createAppErrorResponse(
                "CLASSROOM_ASSIGNMENT_TYPE_RETIRED",
                "Create quizzes and worksheets inside a lesson",
                400
            );
        }

        if (type === "quiz" && !quizSetId) {
            return createAppErrorResponse("INVALID_PAYLOAD", "Quiz requires a question set", 400);
        }

        if (type === "worksheet") {
            const parsedWorksheet = validateWorksheetData(body.worksheetData);
            if (!parsedWorksheet.ok) {
                return createAppErrorResponse("INVALID_PAYLOAD", "Worksheet data is invalid", 400);
            }
        }

        const classroom = await db.classroom.findUnique({
            where: { id: resolvedParams.id },
            include: {
                assignments: { select: { id: true } },
                students: { select: { id: true, loginCode: true } },
            }
        });

        if (!classroom || classroom.teacherId !== session.user.id) {
            return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
        }

        let quizData = body.quizData || null;
        let resolvedMaxScore = maxScore || 10;
        const gradingRubric = parseGradingRubric(body.gradingRubric, resolvedMaxScore);
        if (body.gradingRubric != null && !gradingRubric) {
            return createAppErrorResponse("INVALID_PAYLOAD", "Rubric criteria must be valid and sum to the assignment max score", 400);
        }

        if (quizSetId && type === "quiz") {
            const questionSet = await db.questionSet.findUnique({
                where: { id: quizSetId },
                select: { questions: true, creatorId: true }
            });
            if (!questionSet || questionSet.creatorId !== session.user.id) {
                return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
            }
            quizData = { questions: questionSet.questions };
        }

        if (type === "worksheet") {
            const parsedWorksheet = validateWorksheetData(body.worksheetData);
            if (!parsedWorksheet.ok) {
                return createAppErrorResponse("INVALID_PAYLOAD", "Worksheet data is invalid", 400);
            }
            quizData = parsedWorksheet.data;
            resolvedMaxScore = sumWorksheetMaxScore(parsedWorksheet.data);
        }

        let quizReviewMode: string | null | undefined;
        if (effectiveType === "quiz" && body.quizReviewMode !== undefined) {
            const parsed = parseQuizReviewModeFromRequest(body.quizReviewMode);
            if (!parsed.ok) {
                return createAppErrorResponse("INVALID_PAYLOAD", "Invalid quizReviewMode", 400);
            }
            quizReviewMode = parsed.value === undefined ? null : parsed.value;
        }

        const timeLimitMinutes =
            effectiveType === "quiz" ? normalizeQuizTimeLimitMinutes(body.timeLimitMinutes) : null;
        const mediaReferences = normalizeTeachingMediaReferences(body.mediaReferences);

        const assignment = await db.$transaction(async (tx) => {
            const currentClassroom = await tx.classroom.findFirst({
                where: { id: classroom.id, teacherId: session.user.id },
                select: { academicConfig: true },
            });
            if (!currentClassroom) {
                throw new Error("CLASSROOM_NOT_FOUND_DURING_ASSIGNMENT_CREATE");
            }

            const academicConfig = parseClassroomAcademicConfig(currentClassroom.academicConfig);
            const defaultCategory = academicConfig.categories[0];
            if (!defaultCategory) {
                throw new Error("CLASSROOM_DEFAULT_GRADE_CATEGORY_MISSING");
            }

            const createdAssignment = await tx.assignment.create({
                data: {
                    classId: classroom.id,
                    name,
                    description,
                    maxScore: resolvedMaxScore,
                    type: type || "score",
                    checklists: checklists || [],
                    gradingRubric: gradingRubric ?? null,
                    passScore: passScore ?? null,
                    deadline: deadline ? new Date(deadline) : null,
                    quizSetId: quizSetId || null,
                    quizData,
                    mediaReferences,
                    order: classroom.assignments.length,
                    ...(effectiveType === "quiz" && quizReviewMode !== undefined
                        ? { quizReviewMode }
                        : {}),
                    ...(effectiveType === "quiz" ? { timeLimitMinutes } : {}),
                }
            });

            await tx.classroom.update({
                where: { id: classroom.id, teacherId: session.user.id },
                data: {
                    academicConfig: {
                        ...academicConfig,
                        assignmentMappings: {
                            ...academicConfig.assignmentMappings,
                            [createdAssignment.id]: {
                                termId: academicConfig.activeTermId,
                                categoryId: defaultCategory.id,
                            },
                        },
                    },
                },
            });

            return createdAssignment;
        });

        if (mediaReferences.length > 0) {
            await syncTeachingMediaUsageForOwner(
                session.user.id,
                getTeachingMediaUsageReferences(mediaReferences)
            );
        }

        const notifyLink = "/student";

        const dueStr = assignment.deadline
            ? assignment.deadline.toLocaleString("en-US", {
                  dateStyle: "medium",
                  timeStyle: "short",
              })
            : null;

        await Promise.all(
            classroom.students.map((student) =>
                sendNotification({
                    studentId: student.id,
                    type: "ASSIGNMENT",
                    link: notifyLink,
                    i18n: dueStr
                        ? {
                              titleKey: "notifNewAssignmentTitle",
                              messageKey: "notifNewAssignmentBodyDue",
                              params: { name, due: dueStr },
                          }
                        : {
                              titleKey: "notifNewAssignmentTitle",
                              messageKey: "notifNewAssignmentBody",
                              params: { name },
                          },
                })
            )
        );

        return NextResponse.json(assignment);
    } catch (error) {
        console.error("[ASSIGNMENTS_POST]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await auth();
    const resolvedParams = await params;

    if (!session?.user?.id) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }

    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }

    try {
        const classroom = await db.classroom.findUnique({
            where: { id: resolvedParams.id, teacherId: session.user.id }
        });

        if (!classroom) {
            return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
        }

        const items = await req.json() as Array<{ id: string; order: number }>;
        const assignments = await db.assignment.findMany({
            where: {
                id: {
                    in: items.map((item) => item.id),
                },
            },
            select: {
                id: true,
                classId: true,
            },
        });

        if (assignments.length !== items.length || assignments.some((assignment) => assignment.classId !== resolvedParams.id)) {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }

        await Promise.all(
            items.map((item) =>
                db.assignment.update({
                    where: { id: item.id },
                    data: { order: item.order }
                })
            )
        );

        return new NextResponse(null, { status: 204 });
    } catch (error) {
        console.error("[ASSIGNMENTS_REORDER]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
