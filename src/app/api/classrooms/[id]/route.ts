import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
    AUTH_REQUIRED_MESSAGE,
    FORBIDDEN_MESSAGE,
    INTERNAL_ERROR_MESSAGE,
    NOT_FOUND_MESSAGE,
    createAppErrorResponse,
} from "@/lib/api-error";
import {
    InvalidClassroomBasicUpdateError,
    type ClassroomBasicUpdateInput,
    updateClassroomBasics,
} from "@/lib/services/classroom-settings/update-classroom-basics";
import { getClassroomDashboardForTeacher } from "@/lib/services/classroom-dashboard/get-classroom-dashboard";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { cleanupAssignmentSubmissionFiles } from "@/lib/storage/cleanup-assignment-files";
import { logAuditEvent } from "@/lib/security/audit-log";

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    const session = await auth();

    if (!session || !session.user || !session.user.id) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }

    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }

    try {
        const classroomResult = await getClassroomDashboardForTeacher(id, session.user.id as string);
        if (classroomResult.status === "not_found") {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }
        if (classroomResult.status === "forbidden") {
            return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
        }

        return NextResponse.json(classroomResult.classroom);
    } catch (error) {
        console.error("[CLASSROOM_GET]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    const session = await auth();

    if (!session || !session.user || !session.user.id) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }

    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }

    try {
        const where = session.user.role === "ADMIN" ? { id } : { id, teacherId: session.user.id as string };
        const beforeDelete = await db.classroom.findFirst({
            where,
            select: { id: true, assignments: { select: { id: true, submissions: { select: { studentId: true, content: true } } } } },
        });
        if (!beforeDelete) return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);

        const classroom = await db.$transaction(async (tx) => {
            // Removing students via the classroom cascade would SetNull these
            // authors first. Multiple reactions/votes can then collide on their
            // compound unique indexes before the classroom's boards are removed.
            const studentIds = (await tx.student.findMany({
                where: { classId: id },
                select: { id: true },
            })).map((student) => student.id);
            if (studentIds.length > 0) {
                await tx.boardReaction.deleteMany({ where: { authorStudentId: { in: studentIds } } });
                await tx.boardPollVote.deleteMany({ where: { authorStudentId: { in: studentIds } } });
            }
            await tx.gradebookScoreChange.deleteMany({ where: { classroomId: id } });
            await tx.studentAccessSession.deleteMany({ where: { classId: id } });
            await tx.oMRQuiz.deleteMany({ where: { classId: id } });
            await tx.economyTransaction.deleteMany({ where: { classId: id } });
            await tx.negamonLiveBattleRewardClaim.deleteMany({ where: { classId: id } });
            await tx.arQuestRewardClaim.deleteMany({ where: { classId: id } });
            await tx.lineStudentBinding.deleteMany({ where: { classroomId: id } });
            await tx.lineStudentAccountLink.deleteMany({ where: { classroomId: id } });
            await tx.lineStudentLinkCode.deleteMany({ where: { classroomId: id } });
            await tx.lineTeacherLinkCode.deleteMany({ where: { classroomId: id } });
            await tx.lineAssignmentReminderDelivery.deleteMany({ where: { classroomId: id } });
            await tx.classroomLineReminderSetting.deleteMany({ where: { classroomId: id } });
            await tx.lineBotGroup.deleteMany({ where: { classroomId: id } });
            return tx.classroom.delete({ where });
        });

        if (beforeDelete) {
            const cleanup = await cleanupAssignmentSubmissionFiles(beforeDelete.assignments.flatMap((assignment) => assignment.submissions.map((submission) => ({
                classId: beforeDelete.id,
                assignmentId: assignment.id,
                studentId: submission.studentId,
                content: submission.content,
            }))));
            if (cleanup.failed > 0) logAuditEvent({
                actorUserId: session.user.id,
                action: "assignment_submission_file.cleanup_failed",
                category: "classroom",
                status: "error",
                targetType: "classroom",
                targetId: beforeDelete.id,
                metadata: { failedFiles: cleanup.failed },
            });
        }

        return NextResponse.json(classroom);
    } catch (error) {
        console.error("[CLASSROOM_DELETE]", error);
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "P2025"
        ) {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }
        const prismaCode = typeof error === "object" && error !== null && "code" in error &&
            typeof error.code === "string" && /^P\d{4}$/.test(error.code) ? error.code : null;
        return createAppErrorResponse("INTERNAL_ERROR", prismaCode ? `${INTERNAL_ERROR_MESSAGE} (${prismaCode})` : INTERNAL_ERROR_MESSAGE, 500);
    }
}

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    const session = await auth();

    if (!session || !session.user || !session.user.id) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }

    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }

    try {
        const body = await req.json() as ClassroomBasicUpdateInput;
        const classroom = await updateClassroomBasics({
            classroomId: id,
            teacherId: session.user.id as string,
            body,
        });

        return NextResponse.json(classroom);
    } catch (error) {
        if (error instanceof InvalidClassroomBasicUpdateError) {
            return createAppErrorResponse("INVALID_PAYLOAD", error.message, 400);
        }

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "P2025"
        ) {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }

        console.error("[CLASSROOM_PATCH]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
