import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  bangkokDateString,
  saveClassroomAttendance,
} from "@/lib/services/classroom-attendance/save-classroom-attendance";

const classroomFindUnique = vi.fn();
const studentFindMany = vi.fn();
const studentUpdate = vi.fn();
const attendanceRecordUpsert = vi.fn();
const transaction = vi.fn();

const testDb = {
  classroom: { findUnique: classroomFindUnique },
  student: { findMany: studentFindMany, update: studentUpdate },
  attendanceRecord: { upsert: attendanceRecordUpsert },
  $transaction: transaction,
};

describe("save classroom attendance by date", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    classroomFindUnique.mockResolvedValue({ id: "class-1" });
    studentFindMany.mockResolvedValue([{ id: "student-1", classId: "class-1" }]);
    studentUpdate.mockResolvedValue({ id: "student-1" });
    attendanceRecordUpsert.mockResolvedValue({ id: "record-1" });
    transaction.mockResolvedValue([]);
  });

  it("rejects an invalid calendar date", async () => {
    const result = await saveClassroomAttendance(
      {
        classroomId: "class-1",
        teacherId: "teacher-1",
        date: "2026-02-30",
        updates: [{ studentId: "student-1", status: "PRESENT" }],
      },
      { db: testDb as never }
    );

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(classroomFindUnique).not.toHaveBeenCalled();
  });

  it("stores a historical date without replacing today's student status", async () => {
    const result = await saveClassroomAttendance(
      {
        classroomId: "class-1",
        teacherId: "teacher-1",
        date: "2020-01-15",
        updates: [{ studentId: "student-1", status: "LATE" }],
      },
      { db: testDb as never }
    );

    expect(result).toEqual({ ok: true, classroomId: "class-1", savedCount: 1, date: "2020-01-15" });
    expect(studentUpdate).not.toHaveBeenCalled();
    expect(attendanceRecordUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { date_studentId: { date: new Date("2020-01-15T00:00:00.000Z"), studentId: "student-1" } },
        update: { classId: "class-1", status: "LATE" },
      })
    );
  });

  it("also updates the student's current status for the Bangkok current date", async () => {
    const date = bangkokDateString();
    const result = await saveClassroomAttendance(
      {
        classroomId: "class-1",
        teacherId: "teacher-1",
        date,
        updates: [{ studentId: "student-1", status: "ABSENT" }],
      },
      { db: testDb as never }
    );

    expect(result).toMatchObject({ ok: true, date });
    expect(studentUpdate).toHaveBeenCalledWith({
      where: { id: "student-1" },
      data: { attendance: "ABSENT" },
    });
    expect(transaction).toHaveBeenCalledWith(expect.any(Array));
  });

  it("trims and stores an optional attendance note", async () => {
    const result = await saveClassroomAttendance(
      {
        classroomId: "class-1",
        teacherId: "teacher-1",
        date: "2020-01-15",
        updates: [{ studentId: "student-1", status: "SICK", note: "  มีใบรับรองแพทย์  " }],
      },
      { db: testDb as never }
    );

    expect(result).toMatchObject({ ok: true });
    expect(attendanceRecordUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { classId: "class-1", status: "SICK", note: "มีใบรับรองแพทย์" },
        create: expect.objectContaining({ status: "SICK", note: "มีใบรับรองแพทย์" }),
      })
    );
  });
});
