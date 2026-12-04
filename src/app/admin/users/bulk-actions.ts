"use server";

import { createHash } from "node:crypto";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { buildAdminUsersWhere, ADMIN_USERS_ROLE_FILTERS, ADMIN_USERS_VERIFICATION_FILTERS } from "@/lib/admin-users-pagination";
import { deleteUser } from "../admin-actions";
import { logAuditEvent } from "@/lib/security/audit-log";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const selectionSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("ids"), ids: z.array(z.string().min(1)).min(1).max(500) }),
  z.object({
    mode: z.literal("filter"),
    q: z.string().max(200),
    role: z.enum(ADMIN_USERS_ROLE_FILTERS),
    verification: z.enum(ADMIN_USERS_VERIFICATION_FILTERS),
  }),
]);

export type BulkUserSelection = z.infer<typeof selectionSchema>;

async function resolveSelection(raw: BulkUserSelection) {
  const selection = selectionSchema.parse(raw);
  const where = selection.mode === "ids"
    ? { id: { in: [...new Set(selection.ids)] } }
    : buildAdminUsersWhere(selection.q.trim(), selection.role, selection.verification);
  const rows = await db.user.findMany({ where, take: 501, select: { id: true, role: true } });
  if (rows.length > 500) throw new Error("TOO_MANY_USERS");
  const ids = rows.filter((row) => row.role !== "ADMIN").map((row) => row.id).sort();
  return { ids, excludedAdmins: rows.length - ids.length };
}

async function impact(ids: string[]) {
  const classroomRows = await db.classroom.findMany({ where: { teacherId: { in: ids } }, select: { id: true } });
  const classroomIds = classroomRows.map((row) => row.id);
  const [questionSets, linkedStudentProfiles, studentsInClassrooms] = await Promise.all([
    db.questionSet.count({ where: { creatorId: { in: ids } } }),
    db.student.count({ where: { userId: { in: ids } } }),
    classroomIds.length ? db.student.count({ where: { classId: { in: classroomIds } } }) : Promise.resolve(0),
  ]);
  const classrooms = classroomRows.length;
  const fingerprint = createHash("sha256").update(JSON.stringify({ ids, classroomIds, questionSets, linkedStudentProfiles, studentsInClassrooms })).digest("hex");
  return { classrooms, questionSets, linkedStudentProfiles, studentsInClassrooms, fingerprint };
}

export async function previewBulkDeleteUsers(raw: BulkUserSelection) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return { ok: false as const, error: "ไม่อนุญาต" };
  try {
    const selection = await resolveSelection(raw);
    if (!selection.ids.length) return { ok: false as const, error: "ไม่มีบัญชีที่ลบได้" };
    return { ok: true as const, count: selection.ids.length, excludedAdmins: selection.excludedAdmins, ...await impact(selection.ids) };
  } catch {
    return { ok: false as const, error: "ตรวจรายการไม่สำเร็จหรือมีบัญชีมากเกินขอบเขตต่อครั้ง" };
  }
}

export async function executeBulkDeleteUsers(raw: BulkUserSelection, fingerprint: string, confirmation: string) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return { ok: false as const, error: "ไม่อนุญาต" };
  try {
    const selection = await resolveSelection(raw);
    const currentImpact = await impact(selection.ids);
    if (!selection.ids.length || fingerprint !== currentImpact.fingerprint || ![`ลบ ${selection.ids.length}`, `DELETE ${selection.ids.length}`].includes(confirmation)) {
      return { ok: false as const, error: "รายการเปลี่ยนแล้ว กรุณาตรวจและยืนยันใหม่" };
    }
    let deleted = 0;
    const failed: string[] = [];
    logAuditEvent({ actorUserId: session.user.id, action: "admin.user.bulk_delete_started", targetType: "user", metadata: { requested: selection.ids.length, excludedAdmins: selection.excludedAdmins } });
    for (const id of selection.ids) {
      // A role may change after the preview. Bulk deletion must never reach an Admin account.
      const current = await db.user.findUnique({ where: { id }, select: { role: true } }).catch(() => null);
      const result = !current || current.role === "ADMIN"
        ? { success: false as const, errorKey: current ? "admin_excluded" : "user_missing_or_unavailable" }
        : await deleteUser(id).catch(() => ({ success: false as const, errorKey: "unexpected_error" }));
      if (result.success) deleted += 1;
      else {
        failed.push(id);
        logAuditEvent({ actorUserId: session.user.id, action: "admin.user.bulk_delete_item_failed", targetType: "user", targetId: id, status: "error", metadata: { reason: result.errorKey } });
      }
    }
    logAuditEvent({ actorUserId: session.user.id, action: "admin.user.bulk_delete_finished", targetType: "user", status: failed.length ? "error" : "success", metadata: { requested: selection.ids.length, deleted, failed: failed.length } });
    revalidatePath("/admin");
    revalidatePath("/admin/users");
    return { ok: true as const, deleted, failed };
  } catch {
    return { ok: false as const, error: "ลบไม่สำเร็จ กรุณาตรวจบันทึกระบบ" };
  }
}
