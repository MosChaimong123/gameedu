import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadClassroomAttendanceMonthSummary,
  loadClassroomAttendanceTermSummary,
  parseAttendanceDateRange,
  parseAttendanceMonth,
} from "@/lib/services/classroom-attendance/load-classroom-attendance-month-summary";

const classroomFindUnique = vi.fn();
const attendanceRecordFindMany = vi.fn();
const testDb = {
  classroom: { findUnique: classroomFindUnique },
  attendanceRecord: { findMany: attendanceRecordFindMany },
};

describe("classroom attendance month summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    classroomFindUnique.mockResolvedValue({ id: "class-1" });
  });

  it("parses a valid month into an exclusive UTC range", () => {
    expect(parseAttendanceMonth("2026-11")).toEqual({
      month: "2026-11",
      start: new Date("2026-11-01T00:00:00.000Z"),
      end: new Date("2026-12-01T00:00:00.000Z"),
    });
    expect(parseAttendanceMonth("2026-13")).toBeNull();
  });

  it("parses an inclusive term range into an exclusive UTC query range", () => {
    expect(parseAttendanceDateRange("2026-11-01", "2027-04-30")).toEqual({
      from: "2026-11-01",
      to: "2027-04-30",
      start: new Date("2026-11-01T00:00:00.000Z"),
      end: new Date("2027-05-01T00:00:00.000Z"),
    });
    expect(parseAttendanceDateRange("2027-05-01", "2026-11-01")).toBeNull();
  });

  it("deduplicates legacy rows and prefers the canonical daily record", async () => {
    attendanceRecordFindMany.mockResolvedValue([
      { studentId: "student-1", status: "ABSENT", date: new Date("2026-11-10T08:30:00.000Z") },
      { studentId: "student-2", status: "LATE", date: new Date("2026-11-10T08:00:00.000Z") },
      { studentId: "student-1", status: "PRESENT", date: new Date("2026-11-10T00:00:00.000Z") },
      { studentId: "student-1", status: "SICK", date: new Date("2026-11-11T00:00:00.000Z") },
    ]);

    const result = await loadClassroomAttendanceMonthSummary(
      { classroomId: "class-1", teacherId: "teacher-1", month: "2026-11" },
      { db: testDb as never }
    );

    expect(result).toMatchObject({
      ok: true,
      month: "2026-11",
      recordedDays: 2,
      recordCount: 3,
      counts: { PRESENT: 1, LATE: 1, SICK: 1, ABSENT: 0 },
    });
    expect(attendanceRecordFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          classId: "class-1",
          date: {
            gte: new Date("2026-11-01T00:00:00.000Z"),
            lt: new Date("2026-12-01T00:00:00.000Z"),
          },
        },
      })
    );
  });

  it("rejects cross-classroom access", async () => {
    classroomFindUnique.mockResolvedValueOnce(null);
    const result = await loadClassroomAttendanceMonthSummary(
      { classroomId: "other-class", teacherId: "teacher-1", month: "2026-11" },
      { db: testDb as never }
    );
    expect(result).toMatchObject({ ok: false, status: 403 });
    expect(attendanceRecordFindMany).not.toHaveBeenCalled();
  });

  it("builds per-student term totals and attendance percentages", async () => {
    classroomFindUnique.mockResolvedValueOnce({
      id: "class-1",
      students: [
        { id: "student-1", name: "A", nickname: null, order: 0 },
        { id: "student-2", name: "B", nickname: null, order: 1 },
      ],
    });
    attendanceRecordFindMany.mockResolvedValue([
      { studentId: "student-1", status: "PRESENT", note: null, date: new Date("2026-11-01T00:00:00.000Z") },
      { studentId: "student-2", status: "ABSENT", note: "ไม่แจ้ง", date: new Date("2026-11-01T00:00:00.000Z") },
      { studentId: "student-1", status: "LATE", note: "รถติด", date: new Date("2026-11-02T00:00:00.000Z") },
      { studentId: "student-2", status: "SICK", note: "มีใบรับรองแพทย์", date: new Date("2026-11-02T00:00:00.000Z") },
    ]);

    const result = await loadClassroomAttendanceTermSummary(
      { classroomId: "class-1", teacherId: "teacher-1", from: "2026-11-01", to: "2027-04-30" },
      { db: testDb as never }
    );

    expect(result).toMatchObject({
      ok: true,
      recordedDays: 2,
      classAttendancePercent: 50,
      belowThresholdCount: 1,
      totals: { PRESENT: 1, LATE: 1, ABSENT: 1, SICK: 1 },
      students: [
        { id: "student-1", attendancePercent: 100, unrecordedCount: 0, entries: expect.arrayContaining([{ date: "2026-11-02", status: "LATE", note: "รถติด" }]) },
        { id: "student-2", attendancePercent: 0, unrecordedCount: 0, entries: expect.arrayContaining([{ date: "2026-11-01", status: "ABSENT", note: "ไม่แจ้ง" }]) },
      ],
    });
  });
});
