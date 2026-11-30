import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
    AUTH_REQUIRED_MESSAGE,
    createAppErrorResponse,
    FORBIDDEN_MESSAGE,
    INTERNAL_ERROR_MESSAGE,
} from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import {
    loadClassroomAttendanceTermSummary,
} from "@/lib/services/classroom-attendance/load-classroom-attendance-month-summary";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = await auth();
    if (!session?.user?.id) return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    if (!isTeacherOrAdmin(session.user.role)) return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);

    try {
        const searchParams = new URL(req.url).searchParams;
        const result = await loadClassroomAttendanceTermSummary({
            classroomId: id,
            teacherId: session.user.id,
            from: searchParams.get("from") ?? undefined,
            to: searchParams.get("to") ?? undefined,
        });
        if (!result.ok) {
            return createAppErrorResponse(
                result.status === 400 ? "INVALID_PAYLOAD" : "FORBIDDEN",
                result.message,
                result.status
            );
        }
        return NextResponse.json(result);
    } catch (error) {
        console.error("[ATTENDANCE_SUMMARY_GET]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
