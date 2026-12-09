import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { parseClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";
import { toPrismaJson } from "@/lib/prisma-json";
import { createAppErrorResponse, AUTH_REQUIRED_MESSAGE, FORBIDDEN_MESSAGE } from "@/lib/api-error";

type SetItem = {
  name: string;
  description: string | null;
  type: string;
  maxScore: number;
  passScore: number | null;
  checklists: unknown;
  gradingRubric: unknown;
};
type AssignmentSet = { id: string; name: string; createdAt: string; items: SetItem[] };

const supportedTypes = new Set(["score", "standard", "checklist", "homework"]);

function settingsObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function readSets(settings: unknown): AssignmentSet[] {
  const raw = settingsObject(settings).assignmentSets;
  if (!Array.isArray(raw)) return [];
  return raw.filter((set): set is AssignmentSet =>
    !!set && typeof set === "object" && typeof set.id === "string" &&
    typeof set.name === "string" && Array.isArray(set.items) &&
    set.items.length <= 100 && set.items.every((item: SetItem) =>
      !!item && typeof item.name === "string" && item.name.length <= 200 &&
      supportedTypes.has(item.type) && Number.isInteger(item.maxScore) &&
      item.maxScore > 0 && item.maxScore <= 10000
    )
  ).slice(0, 30);
}

async function access(classId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: createAppErrorResponse("AUTH_REQUIRED", AUTH_REQUIRED_MESSAGE, 401) };
  if (!isTeacherOrAdmin(session.user.role)) return { error: createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403) };
  const classroom = await db.classroom.findFirst({
    where: { id: classId, teacherId: session.user.id }, select: { id: true },
  });
  if (!classroom) return { error: createAppErrorResponse("FORBIDDEN", FORBIDDEN_MESSAGE, 403) };
  return { userId: session.user.id };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const permission = await access(id);
  if (permission.error) return permission.error;
  const user = await db.user.findUnique({ where: { id: permission.userId }, select: { settings: true } });
  return NextResponse.json({ sets: readSets(user?.settings).map(({ id, name, createdAt, items }) => ({ id, name, createdAt, count: items.length })) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const permission = await access(id);
  if (permission.error) return permission.error;
  const userId = permission.userId!;
  let body: { action?: string; name?: string; setId?: string };
  try {
    const value: unknown = await req.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_BODY");
    body = value as typeof body;
  } catch { return createAppErrorResponse("INVALID_PAYLOAD", "Invalid request", 400); }

  if (body.action === "save") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 80) return createAppErrorResponse("INVALID_PAYLOAD", "Set name must be 1–80 characters", 400);
    const assignments = await db.assignment.findMany({ where: { classId: id, type: { in: [...supportedTypes] } }, orderBy: { order: "asc" } });
    if (!assignments.length || assignments.length > 100) return createAppErrorResponse("INVALID_PAYLOAD", "Set must contain 1–100 supported assignments", 400);
    const items: SetItem[] = assignments.map((a) => ({
      name: a.name, description: a.description, type: a.type, maxScore: a.maxScore,
      passScore: a.passScore, checklists: a.checklists, gradingRubric: a.gradingRubric,
    }));
    const set: AssignmentSet = { id: randomUUID(), name, createdAt: new Date().toISOString(), items };
    const user = await db.user.findUnique({ where: { id: userId }, select: { settings: true } });
    const settings = settingsObject(user?.settings);
    const sets = readSets(settings);
    if (sets.length >= 30) return createAppErrorResponse("INVALID_PAYLOAD", "Maximum 30 sets", 400);
    await db.user.update({ where: { id: userId }, data: { settings: toPrismaJson({ ...settings, assignmentSets: [...sets, set] }) } });
    return NextResponse.json({ set: { id: set.id, name: set.name, createdAt: set.createdAt, count: items.length } });
  }

  if (body.action === "apply") {
    if (typeof body.setId !== "string") return createAppErrorResponse("INVALID_PAYLOAD", "Set is required", 400);
    const user = await db.user.findUnique({ where: { id: userId }, select: { settings: true } });
    const set = readSets(user?.settings).find((entry) => entry.id === body.setId);
    if (!set) return createAppErrorResponse("NOT_FOUND", "Set not found", 404);
    const created = await db.$transaction(async (tx) => {
      const classroom = await tx.classroom.findFirst({ where: { id, teacherId: userId }, select: { academicConfig: true } });
      if (!classroom) throw new Error("CLASSROOM_NOT_FOUND");
      const academicConfig = parseClassroomAcademicConfig(classroom.academicConfig);
      const category = academicConfig.categories[0];
      if (!category) throw new Error("CLASSROOM_DEFAULT_GRADE_CATEGORY_MISSING");
      const existing = await tx.assignment.count({ where: { classId: id } });
      const result = [];
      const mappings = { ...academicConfig.assignmentMappings };
      for (const [index, item] of set.items.entries()) {
        const assignment = await tx.assignment.create({ data: {
          classId: id, name: item.name, description: item.description,
          type: item.type, maxScore: item.maxScore, passScore: item.passScore,
          checklists: item.checklists == null ? null : toPrismaJson(item.checklists),
          gradingRubric: item.gradingRubric == null ? null : toPrismaJson(item.gradingRubric),
          visible: false, deadline: null, order: existing + index,
        } });
        mappings[assignment.id] = { termId: academicConfig.activeTermId, categoryId: category.id };
        result.push(assignment);
      }
      await tx.classroom.update({ where: { id, teacherId: userId }, data: { academicConfig: { ...academicConfig, assignmentMappings: mappings } } });
      return result;
    });
    return NextResponse.json({ assignments: created });
  }
  return createAppErrorResponse("INVALID_PAYLOAD", "Unknown action", 400);
}
