import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const findMany = vi.fn();
const findUnique = vi.fn();
const classroomFindMany = vi.fn();
const questionSetCount = vi.fn();
const studentCount = vi.fn();
const deleteUser = vi.fn();
const logAuditEvent = vi.fn();

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({ db: {
  user: { findMany, findUnique },
  classroom: { findMany: classroomFindMany },
  questionSet: { count: questionSetCount },
  student: { count: studentCount },
} }));
vi.mock("@/app/admin/admin-actions", () => ({ deleteUser }));
vi.mock("@/lib/security/audit-log", () => ({ logAuditEvent }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("admin bulk delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ user: { id: "admin-1", role: "ADMIN" } });
    findMany.mockResolvedValue([{ id: "admin-1", role: "ADMIN" }, { id: "teacher-1", role: "TEACHER" }, { id: "student-1", role: "STUDENT" }]);
    findUnique.mockResolvedValue({ role: "TEACHER" });
    classroomFindMany.mockResolvedValue([{ id: "class-1" }]);
    questionSetCount.mockResolvedValue(2);
    studentCount.mockImplementation(async (args) => args.where.classId ? 3 : 1);
    deleteUser.mockResolvedValue({ success: true });
  });

  it("excludes every Admin account and reports affected learning data", async () => {
    const { previewBulkDeleteUsers } = await import("@/app/admin/users/bulk-actions");
    const result = await previewBulkDeleteUsers({ mode: "filter", q: "", role: "ALL", verification: "ALL" });
    expect(result).toMatchObject({ ok: true, count: 2, excludedAdmins: 1, classrooms: 1, questionSets: 2, linkedStudentProfiles: 1, studentsInClassrooms: 3 });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("rejects execution if the preview is stale and never deletes Admin", async () => {
    const { previewBulkDeleteUsers, executeBulkDeleteUsers } = await import("@/app/admin/users/bulk-actions");
    const selection = { mode: "filter" as const, q: "", role: "ALL" as const, verification: "ALL" as const };
    const preview = await previewBulkDeleteUsers(selection);
    if (!preview.ok) throw new Error("preview failed");
    questionSetCount.mockResolvedValue(3);
    const stale = await executeBulkDeleteUsers(selection, preview.fingerprint, "ลบ 2");
    expect(stale.ok).toBe(false);
    expect(deleteUser).not.toHaveBeenCalled();
    questionSetCount.mockResolvedValue(2);
    const result = await executeBulkDeleteUsers(selection, preview.fingerprint, "ลบ 2");
    expect(result).toMatchObject({ ok: true, deleted: 2 });
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(deleteUser).not.toHaveBeenCalledWith("admin-1");
  });

  it("blocks non-admin previews", async () => {
    auth.mockResolvedValue({ user: { id: "teacher-1", role: "TEACHER" } });
    const { previewBulkDeleteUsers } = await import("@/app/admin/users/bulk-actions");
    expect(await previewBulkDeleteUsers({ mode: "ids", ids: ["student-1"] })).toMatchObject({ ok: false });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("reports failed account IDs and audits each failure", async () => {
    const { previewBulkDeleteUsers, executeBulkDeleteUsers } = await import("@/app/admin/users/bulk-actions");
    const selection = { mode: "ids" as const, ids: ["teacher-1", "student-1"] };
    const preview = await previewBulkDeleteUsers(selection);
    if (!preview.ok) throw new Error("preview failed");
    deleteUser.mockResolvedValueOnce({ success: false, errorKey: "delete_failed" });
    const result = await executeBulkDeleteUsers(selection, preview.fingerprint, "ลบ 2");
    expect(result).toMatchObject({ ok: true, deleted: 1, failed: ["student-1"] });
    expect(logAuditEvent).toHaveBeenCalledWith(expect.objectContaining({ action: "admin.user.bulk_delete_item_failed", targetId: "student-1", status: "error" }));
  });

  it("skips an account promoted to Admin after preview", async () => {
    const { previewBulkDeleteUsers, executeBulkDeleteUsers } = await import("@/app/admin/users/bulk-actions");
    const selection = { mode: "ids" as const, ids: ["teacher-1", "student-1"] };
    const preview = await previewBulkDeleteUsers(selection);
    if (!preview.ok) throw new Error("preview failed");
    findUnique.mockResolvedValueOnce({ role: "ADMIN" }).mockResolvedValueOnce({ role: "STUDENT" });
    const result = await executeBulkDeleteUsers(selection, preview.fingerprint, "ลบ 2");
    expect(result).toMatchObject({ ok: true, deleted: 1, failed: ["student-1"] });
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith("teacher-1");
  });
});
