import type { PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import {
    classroomDashboardSelect,
    type ClassroomDashboardStudentViewModel,
    type ClassroomDashboardViewModel,
} from "./classroom-dashboard.types";

type ClassroomDashboardDeps = {
    db: PrismaClient;
};

export type ClassroomDashboardAccessResult =
    | { status: "not_found" }
    | { status: "forbidden" }
    | { status: "ok"; classroom: ClassroomDashboardViewModel };

export async function getClassroomDashboard(
    classroomId: string,
    deps: ClassroomDashboardDeps = { db }
): Promise<ClassroomDashboardViewModel | null> {
    const classroom = await deps.db.classroom.findUnique({
        where: {
            id: classroomId,
        },
        select: classroomDashboardSelect,
    });

    if (!classroom) {
        return null;
    }

    const links = await deps.db.lineStudentAccountLink.findMany({
        where: {
            classroomId,
        },
        select: {
            studentId: true,
            lineUserId: true,
            createdAt: true,
        },
    });

    const legacyLineBindings = await deps.db.lineStudentBinding.findMany({
        where: { classroomId },
        select: { studentId: true, lineDisplayName: true },
    });

    const linkByStudentId = new Map(
        links.map((link) => [link.studentId, link] as const)
    );
    const lineNameByStudentId = new Map(
        legacyLineBindings.map((binding) => [binding.studentId, binding.lineDisplayName] as const)
    );

    return {
        ...classroom,
        students: classroom.students.map(
            (student): ClassroomDashboardStudentViewModel => ({
                ...student,
                lineLink: {
                    linked: linkByStudentId.has(student.id),
                    linkedAt: linkByStudentId.get(student.id)?.createdAt ?? null,
                    lineUserId: linkByStudentId.get(student.id)?.lineUserId ?? null,
                    displayName: lineNameByStudentId.get(student.id)?.trim() || null,
                },
            })
        ),
    };
}

export async function getClassroomDashboardForTeacher(
    classroomId: string,
    teacherId: string,
    deps: ClassroomDashboardDeps = { db }
): Promise<ClassroomDashboardAccessResult> {
    const classroomOwner = await deps.db.classroom.findUnique({
        where: {
            id: classroomId,
        },
        select: {
            teacherId: true,
        },
    });

    if (!classroomOwner) {
        return { status: "not_found" };
    }

    if (classroomOwner.teacherId !== teacherId) {
        return { status: "forbidden" };
    }

    const classroom = await getClassroomDashboard(classroomId, deps);
    if (!classroom) {
        return { status: "not_found" };
    }

    return {
        status: "ok",
        classroom,
    };
}
