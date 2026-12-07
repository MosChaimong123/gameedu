import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
    AUTH_REQUIRED_MESSAGE,
    FORBIDDEN_MESSAGE,
    INTERNAL_ERROR_MESSAGE,
    NOT_FOUND_MESSAGE,
    createAppErrorResponse,
} from "@/lib/api-error";
import { db } from "@/lib/db";
import { pushLineFlex, pushLineText } from "@/lib/line-bot/client";
import { getLineAppUrl, isLineBotEnabled, isLineClassroomExplicitlyInPilot, isLineGradeResultNotificationsEnabled } from "@/lib/line-bot/config";
import { canUseLineFeature } from "@/lib/line-bot/plan-access";
import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { logAuditEvent } from "@/lib/security/audit-log";
import {
    buildAssignmentAnnounceFlexBubble,
    buildResultAnnounceFlexBubble,
} from "@/lib/line-bot/reminder-flex";
import { isTeacherOrAdmin } from "@/lib/role-guards";

type AnnounceKind = "assignment" | "result";

function getAssignmentUrl(assignmentId: string): string | undefined {
    const base = getLineAppUrl()?.replace(/\/$/, "");
    return base ? `${base}/student/access/assignments/${encodeURIComponent(assignmentId)}` : undefined;
}

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string; assignmentId: string }> }
) {
    const session = await auth();
    const { id, assignmentId } = await params;

    if (!session?.user?.id) {
        return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    }
    if (!isTeacherOrAdmin(session.user.role)) {
        return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
    }
    if (!isLineBotEnabled()) return createAppErrorResponse("INTERNAL_ERROR", "LINE bot is not enabled", 503);

    const body = (await req.json().catch(() => null)) as { kind?: AnnounceKind } | null;
    const kind: AnnounceKind = body?.kind === "result" ? "result" : "assignment";

    try {
        const assignment = await db.assignment.findUnique({
            where: { id: assignmentId, classId: id },
            select: {
                id: true,
                name: true,
                deadline: true,
                classroom: {
                    select: {
                        id: true,
                        name: true,
                        teacherId: true,
                        teacher: {
                            select: { role: true, plan: true, planStatus: true, planExpiry: true },
                        },
                        students: { select: { id: true } },
                        lineBotGroups: {
                            where: { isActive: true },
                            select: { id: true, lineGroupId: true },
                        },
                    },
                },
            },
        });

        if (!assignment) {
            return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
        }
        if (assignment.classroom.teacherId !== session.user.id) {
            return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);
        }
        if (!canUseLineFeature(assignment.classroom.teacher, "lineAutoReminders")) {
            return createAppErrorResponse(
                "PLAN_LIMIT_AI_FEATURE",
                "การประกาศงานผ่าน LINE ใช้ได้ในแผน Plus หรือ School",
                403
            );
        }

        const groups = assignment.classroom.lineBotGroups;
        const actionUrl = getAssignmentUrl(assignment.id);
        const totalStudents = assignment.classroom.students.length;
        const bubble =
            kind === "result"
                ? buildResultAnnounceFlexBubble({
                      classroomName: assignment.classroom.name,
                      assignmentName: assignment.name,
                      actionUrl,
                  })
                : buildAssignmentAnnounceFlexBubble({
                      classroomName: assignment.classroom.name,
                      assignmentName: assignment.name,
                      deadline: assignment.deadline,
                      totalStudents,
                      actionUrl,
                  });

        const altText =
            kind === "result"
                ? `ประกาศผล: ${assignment.name} (ห้อง ${assignment.classroom.name})`
                : `ประกาศงานใหม่: ${assignment.name} (ห้อง ${assignment.classroom.name})`;

        let sentCount = 0;
        let failedCount = 0;
        for (const group of groups) {
            try {
                await pushLineFlex(group.lineGroupId, altText, bubble);
                sentCount += 1;
            } catch (error) {
                failedCount += 1;
                console.error("[ASSIGNMENT_LINE_ANNOUNCE_POST]", error);
            }
        }

        let directSentCount = 0;
        let directFailedCount = 0;
        const directEnabled = kind === "result"
            && isLineGradeResultNotificationsEnabled()
            && isLineClassroomExplicitlyInPilot(id)
            && Boolean(actionUrl);
        if (directEnabled) {
            const submissions = await db.assignmentSubmission.findMany({
                where: { assignmentId: assignment.id, studentId: { in: assignment.classroom.students.map((student) => student.id) } },
                select: { studentId: true, content: true },
            });
            const reviewedStudentIds = [...new Set(submissions
                .filter((submission) => Boolean(parseStudentTextSubmissionContent(submission.content)?.teacherReview))
                .map((submission) => submission.studentId))];
            if (reviewedStudentIds.length) {
                const links = await db.lineStudentAccountLink.findMany({
                    where: { classroomId: id, studentId: { in: reviewedStudentIds } },
                    select: { lineUserId: true },
                });
                const recipients = [...new Set(links.map((link) => link.lineUserId))];
                const message = `ครูตรวจงาน “${assignment.name.slice(0, 120)}” แล้ว\nเปิดดูผลของคุณใน GameEdu: ${actionUrl}`;
                for (const lineUserId of recipients) {
                    try {
                        await pushLineText(lineUserId, message);
                        directSentCount += 1;
                    } catch {
                        directFailedCount += 1;
                        console.error("[ASSIGNMENT_LINE_RESULT_DM] delivery failed");
                    }
                }
            }
        }

        if (kind === "result") logAuditEvent({
            actorUserId: session.user.id,
            action: "line.assignment.result_announced",
            category: "line",
            status: failedCount + directFailedCount === 0 ? "success" : "error",
            targetType: "Assignment",
            targetId: assignment.id,
            metadata: { classroomId: id, lineGroupSent: sentCount, lineGroupFailed: failedCount, directSent: directSentCount, directFailed: directFailedCount, directEnabled },
        });

        return NextResponse.json({
            success: failedCount === 0 && directFailedCount === 0,
            kind,
            lineGroupCount: groups.length,
            sentCount,
            failedCount: failedCount + directFailedCount,
            directSentCount,
            directFailedCount,
            directNotificationsEnabled: directEnabled,
        });
    } catch (error) {
        console.error("[ASSIGNMENT_LINE_ANNOUNCE_POST]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
