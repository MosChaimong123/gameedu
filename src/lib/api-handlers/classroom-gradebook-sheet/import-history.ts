import { db } from "@/lib/db";

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

export function encodeImportHistoryCursor(input: { appliedAt: Date; id: string }) {
  return Buffer.from(JSON.stringify({ at: input.appliedAt.toISOString(), id: input.id }), "utf8").toString("base64url");
}

export function decodeImportHistoryCursor(cursor: string | undefined) {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { at?: unknown; id?: unknown };
    const appliedAt = typeof parsed.at === "string" ? new Date(parsed.at) : new Date(NaN);
    if (!Number.isFinite(appliedAt.getTime()) || typeof parsed.id !== "string" || !OBJECT_ID_RE.test(parsed.id)) return null;
    return { appliedAt, id: parsed.id };
  } catch {
    return null;
  }
}

function metadataText(value: unknown, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entry = (value as Record<string, unknown>)[key];
  return typeof entry === "string" ? entry : null;
}

export async function getClassroomGradebookImportHistory(input: {
  classroomId: string;
  userId: string;
  studentId?: string;
  assignmentId?: string;
  changeKind?: "ADDED" | "CHANGED" | "DELETED";
  academicYear?: string;
  termId?: string;
  termUnspecified?: boolean;
  cursor?: string;
  limit?: number;
}) {
  const decodedCursor = decodeImportHistoryCursor(input.cursor);
  if (input.cursor && !decodedCursor) return { invalidCursor: true as const };
  const classroom = await db.classroom.findFirst({
    where: { id: input.classroomId, teacherId: input.userId },
    select: {
      id: true,
      gradebookSheet: { select: { id: true } },
      students: { orderBy: { order: "asc" }, select: { id: true, name: true } },
      assignments: { orderBy: { order: "asc" }, select: { id: true, name: true } },
    },
  });
  if (!classroom) return null;
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const baseWhere = {
    classroomId: input.classroomId,
    ...(input.studentId ? { studentId: input.studentId } : {}),
    ...(input.assignmentId ? { assignmentId: input.assignmentId } : {}),
    ...(input.changeKind ? { changeKind: input.changeKind } : {}),
    ...(input.termUnspecified
      ? { academicYear: input.academicYear ?? null, termId: null }
      : {
          ...(input.academicYear ? { academicYear: input.academicYear } : {}),
          ...(input.termId ? { termId: input.termId } : {}),
        }),
  };
  const [page, drafts, statsRows] = await Promise.all([db.gradebookScoreChange.findMany({
    where: {
      ...baseWhere,
      ...(decodedCursor ? {
        OR: [
          { appliedAt: { lt: decodedCursor.appliedAt } },
          { appliedAt: decodedCursor.appliedAt, id: { lt: decodedCursor.id } },
        ],
      } : {}),
    },
    orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  }), classroom.gradebookSheet ? db.gradebookSheetImportDraft.findMany({
    where: { workbookId: classroom.gradebookSheet.id, requestedById: input.userId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, status: true, changeCount: true, expiresAt: true, appliedAt: true, createdAt: true },
  }) : [], db.gradebookScoreChange.groupBy({
    by: ["academicYear", "termId", "termName", "changeKind"],
    where: { classroomId: input.classroomId },
    _count: { _all: true },
  })]);
  const hasMore = page.length > limit;
  const changes = page.slice(0, limit);
  const last = changes.at(-1);
  const nextCursor = hasMore && last ? encodeImportHistoryCursor(last) : null;
  const actorIds = [...new Set(changes.map((change) => change.actorUserId))];
  const studentIds = [...new Set(changes.map((change) => change.studentId))];
  const assignmentIds = [...new Set(changes.map((change) => change.assignmentId))];
  const [actors, students, assignments] = await Promise.all([
    actorIds.length ? db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, email: true } }) : [],
    studentIds.length ? db.student.findMany({ where: { id: { in: studentIds }, classId: input.classroomId }, select: { id: true, name: true } }) : [],
    assignmentIds.length ? db.assignment.findMany({ where: { id: { in: assignmentIds }, classId: input.classroomId }, select: { id: true, name: true } }) : [],
  ]);
  const actorById = new Map(actors.map((actor) => [actor.id, actor]));
  const studentById = new Map(students.map((student) => [student.id, student.name]));
  const assignmentById = new Map(assignments.map((assignment) => [assignment.id, assignment.name]));
  const groups = new Map<string, {
    draftId: string;
    appliedAt: Date;
    actor: { id: string; name: string | null; email: string | null };
    counts: { added: number; changed: number; deleted: number; total: number };
    changes: {
      id: string;
      changeKind: string;
      studentId: string;
      studentName: string;
      assignmentId: string;
      assignmentName: string;
      previousScore: number | null;
      newScore: number | null;
    }[];
  }>();

  for (const change of changes) {
    const actor = actorById.get(change.actorUserId);
    const group = groups.get(change.draftId) ?? {
      draftId: change.draftId,
      appliedAt: change.appliedAt,
      actor: { id: change.actorUserId, name: actor?.name ?? null, email: actor?.email ?? null },
      counts: { added: 0, changed: 0, deleted: 0, total: 0 },
      changes: [],
    };
    if (change.changeKind === "ADDED") group.counts.added += 1;
    else if (change.changeKind === "CHANGED") group.counts.changed += 1;
    else if (change.changeKind === "DELETED") group.counts.deleted += 1;
    group.counts.total += 1;
    group.changes.push({
      id: change.id,
      changeKind: change.changeKind,
      studentId: change.studentId,
      studentName: metadataText(change.metadata, "studentName") ?? studentById.get(change.studentId) ?? change.studentId,
      assignmentId: change.assignmentId,
      assignmentName: metadataText(change.metadata, "assignmentName") ?? assignmentById.get(change.assignmentId) ?? change.assignmentId,
      previousScore: change.previousScore,
      newScore: change.newScore,
    });
    groups.set(change.draftId, group);
  }
  const now = Date.now();
  const stats = new Map<string, {
    academicYear: string | null;
    termId: string | null;
    termName: string | null;
    counts: { added: number; changed: number; deleted: number; total: number };
  }>();
  for (const row of statsRows) {
    const key = `${row.academicYear ?? ""}:${row.termId ?? ""}`;
    const current = stats.get(key) ?? {
      academicYear: row.academicYear,
      termId: row.termId,
      termName: row.termName,
      counts: { added: 0, changed: 0, deleted: 0, total: 0 },
    };
    const count = row._count._all;
    if (row.changeKind === "ADDED") current.counts.added += count;
    else if (row.changeKind === "CHANGED") current.counts.changed += count;
    else if (row.changeKind === "DELETED") current.counts.deleted += count;
    current.counts.total += count;
    stats.set(key, current);
  }
  return {
    invalidCursor: false as const,
    imports: [...groups.values()],
    nextCursor,
    hasMore,
    drafts: drafts.map((draft) => ({
      ...draft,
      displayStatus: draft.status === "DRAFT" && draft.expiresAt.getTime() <= now ? "EXPIRED" : draft.status,
    })),
    filterOptions: {
      students: classroom.students,
      assignments: classroom.assignments,
      terms: [...stats.values()].map((entry) => ({ academicYear: entry.academicYear, termId: entry.termId, termName: entry.termName })),
    },
    stats: [...stats.values()],
  };
}
