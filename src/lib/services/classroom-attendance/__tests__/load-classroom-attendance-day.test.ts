import { describe, expect, it, vi } from "vitest";
import { loadClassroomAttendanceDay } from "@/lib/services/classroom-attendance/load-classroom-attendance-day";

describe("load classroom attendance day", () => {
  it("loads legacy records within the day and prefers the canonical dated record", async () => {
    const classroomFindUnique = vi.fn().mockResolvedValue({ id: "class-1" });
    const attendanceRecordFindMany = vi.fn().mockResolvedValue([
      { studentId: "student-1", status: "ABSENT", note: "legacy", date: new Date("2020-01-15T10:00:00.000Z") },
      { studentId: "student-2", status: "LATE", note: null, date: new Date("2020-01-15T09:00:00.000Z") },
      { studentId: "student-1", status: "PRESENT", note: "มาเรียนแล้ว", date: new Date("2020-01-15T00:00:00.000Z") },
    ]);

    const result = await loadClassroomAttendanceDay(
      { classroomId: "class-1", teacherId: "teacher-1", date: "2020-01-15" },
      {
        db: {
          classroom: { findUnique: classroomFindUnique },
          attendanceRecord: { findMany: attendanceRecordFindMany },
        } as never,
      }
    );

    expect(result).toEqual({
      ok: true,
      date: "2020-01-15",
      records: [
        { studentId: "student-1", status: "PRESENT", note: "มาเรียนแล้ว" },
        { studentId: "student-2", status: "LATE", note: null },
      ],
    });
    expect(attendanceRecordFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          classId: "class-1",
          date: {
            gte: new Date("2020-01-15T00:00:00.000Z"),
            lt: new Date("2020-01-16T00:00:00.000Z"),
          },
        },
      })
    );
  });
});
