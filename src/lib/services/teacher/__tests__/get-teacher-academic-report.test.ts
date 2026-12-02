import { describe, expect, it, vi } from "vitest";

import {
    getTeacherAcademicReport,
    resolveAcademicTermDateRange,
} from "@/lib/services/teacher/get-teacher-academic-report";

const academicConfig = {
    version: 1,
    academicYear: "2570",
    activeTermId: "term-1",
    terms: [
        { id: "term-1", name: "ภาคเรียนที่ 1" },
        { id: "term-2", name: "ภาคเรียนที่ 2" },
    ],
    categories: [{ id: "coursework", name: "งานระหว่างเรียน", weight: 100 }],
    gradeBands: [
        { label: "A", minPercent: 80 },
        { label: "D", minPercent: 50 },
        { label: "F", minPercent: 0 },
    ],
    assignmentMappings: {
        "assignment-1": { termId: "term-1", categoryId: "coursework" },
    },
    missingScorePolicy: "zero",
    calculationStatus: "active",
};

describe("getTeacherAcademicReport", () => {
    it("converts a Buddhist academic year into the expected school-term range", () => {
        expect(resolveAcademicTermDateRange("2570", "term-1")).toMatchObject({
            from: "2027-05-01",
            to: "2027-10-31",
        });
        expect(resolveAcademicTermDateRange("2570", "term-2")).toMatchObject({
            from: "2027-11-01",
            to: "2028-04-30",
        });
    });

    it("uses tracked gradebook work for averages and exposes highest and lowest students", async () => {
        const classroomFindMany = vi.fn().mockResolvedValue([
            {
                id: "classroom-1",
                name: "ม.1/1",
                grade: "ม.1",
                subjectId: "science_technology",
                academicConfig,
                assignments: [
                    { id: "assignment-1", name: "งานที่ 1", type: "standard", maxScore: 10, passScore: 5, deadline: null, checklists: null },
                    { id: "assignment-untracked", name: "ยังไม่สั่ง", type: "standard", maxScore: 10, passScore: 5, deadline: null, checklists: null },
                ],
                students: [
                    { id: "student-a", name: "A", nickname: null, order: 1, submissions: [{ assignmentId: "assignment-1", score: 10 }] },
                    { id: "student-b", name: "B", nickname: null, order: 2, submissions: [{ assignmentId: "assignment-1", score: 5 }] },
                ],
            },
        ]);
        const attendanceFindMany = vi.fn().mockResolvedValue([
            { classId: "classroom-1", studentId: "student-a", date: new Date("2027-05-01T00:00:00.000Z"), status: "PRESENT" },
            { classId: "classroom-1", studentId: "student-b", date: new Date("2027-05-01T00:00:00.000Z"), status: "ABSENT" },
        ]);

        const result = await getTeacherAcademicReport(
            "teacher-1",
            { subjectId: "science_technology", academicYear: "2570", termId: "term-1" },
            {
                db: {
                    classroom: { findMany: classroomFindMany },
                    attendanceRecord: { findMany: attendanceFindMany },
                } as never,
            }
        );

        expect(result.summary).toMatchObject({
            classroomCount: 1,
            studentCount: 2,
            averageScore: 75,
            highestScore: 100,
            lowestScore: 50,
            submissionRate: 100,
            attendanceRate: 50,
            trackedAssignmentCount: 1,
        });
        expect(result.scoreExtremes.highest.map((student) => student.name)).toEqual(["A"]);
        expect(result.scoreExtremes.lowest.map((student) => student.name)).toEqual(["B"]);
        expect(result.assignments).toHaveLength(1);
        expect(result.assignments[0]).toMatchObject({ name: "งานที่ 1", averagePercent: 75, missingCount: 0 });
        expect(result.studentsNeedingAttention).toEqual([
            expect.objectContaining({ name: "B", reasons: ["low_attendance"] }),
        ]);
        expect(attendanceFindMany).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({ classId: { in: ["classroom-1"] } }),
        }));
    });

    it("keeps classrooms without scores visible and reports null score extremes", async () => {
        const result = await getTeacherAcademicReport(
            "teacher-1",
            {},
            {
                db: {
                    classroom: {
                        findMany: vi.fn().mockResolvedValue([
                            {
                                id: "classroom-empty",
                                name: "ห้องใหม่",
                                grade: null,
                                subjectId: null,
                                academicConfig: null,
                                assignments: [],
                                students: [],
                            },
                        ]),
                    },
                    attendanceRecord: { findMany: vi.fn() },
                } as never,
            }
        );

        expect(result.summary).toMatchObject({
            classroomCount: 1,
            studentCount: 0,
            averageScore: null,
            highestScore: null,
            lowestScore: null,
        });
        expect(result.scoreExtremes).toEqual({ highest: [], lowest: [] });
    });
});
