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
import { isTeacherOrAdmin } from "@/lib/role-guards";
import {
  classroomAcademicConfigSchema,
  parseClassroomAcademicConfig,
} from "@/lib/services/classroom-settings/academic-config";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401) } as const;
  }
  if (!isTeacherOrAdmin(session.user.role)) {
    return { error: createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403) } as const;
  }
  return { teacherId: session.user.id } as const;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireTeacher();
  if ("error" in access) return access.error;
  const { id } = await params;

  try {
    const classroom = await db.classroom.findFirst({
      where: { id, teacherId: access.teacherId },
      select: { academicConfig: true },
    });
    if (!classroom) return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
    return NextResponse.json(parseClassroomAcademicConfig(classroom.academicConfig));
  } catch (error) {
    console.error("[CLASSROOM_ACADEMIC_CONFIG_GET]", error);
    return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireTeacher();
  if ("error" in access) return access.error;
  const { id } = await params;

  try {
    const parsed = classroomAcademicConfigSchema.safeParse(await req.json());
    if (!parsed.success) {
      return createAppErrorResponse("INVALID_PAYLOAD", "Invalid academic configuration", 400);
    }
    const classroomAssignments = await db.classroom.findFirst({
      where: { id, teacherId: access.teacherId },
      select: { assignments: { select: { id: true } } },
    });
    if (!classroomAssignments) {
      return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
    }
    const assignmentIds = new Set(classroomAssignments.assignments.map((assignment) => assignment.id));
    if (Object.keys(parsed.data.assignmentMappings).some((assignmentId) => !assignmentIds.has(assignmentId))) {
      return createAppErrorResponse("INVALID_PAYLOAD", "Invalid assignment mapping", 400);
    }
    const classroom = await db.classroom.update({
      where: { id, teacherId: access.teacherId },
      data: { academicConfig: parsed.data },
      select: { academicConfig: true },
    });
    return NextResponse.json(parseClassroomAcademicConfig(classroom.academicConfig));
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
      return createAppErrorResponse("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
    }
    console.error("[CLASSROOM_ACADEMIC_CONFIG_PATCH]", error);
    return createAppErrorResponse("INTERNAL_ERROR", INTERNAL_ERROR_MESSAGE, 500);
  }
}
