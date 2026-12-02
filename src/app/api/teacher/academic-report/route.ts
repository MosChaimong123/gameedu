import { NextResponse } from "next/server";

import { requireSessionUser } from "@/lib/auth-guards";
import { AUTH_REQUIRED_MESSAGE, FORBIDDEN_MESSAGE, INTERNAL_ERROR_MESSAGE, createAppErrorResponse } from "@/lib/api-error";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { getTeacherAcademicReport } from "@/lib/services/teacher/get-teacher-academic-report";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const user = await requireSessionUser();
    if (!user) return createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401);
    if (!isTeacherOrAdmin(user.role)) return createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403);

    const searchParams = new URL(request.url).searchParams;
    const termParam = searchParams.get("termId");
    try {
        const report = await getTeacherAcademicReport(user.id as string, {
            subjectId: searchParams.get("subjectId") || undefined,
            grade: searchParams.get("grade") || undefined,
            academicYear: searchParams.get("academicYear") || undefined,
            termId: termParam === "term-2" ? "term-2" : "term-1",
            classroomId: searchParams.get("classroomId") || undefined,
        });
        return NextResponse.json(report);
    } catch (error) {
        console.error("[TEACHER_ACADEMIC_REPORT_GET]", error);
        return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
    }
}
