import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockClassroomFindUnique = vi.fn();

vi.mock("@/lib/auth-guards", () => ({
  requireSessionUser: mockRequireSessionUser,
}));

vi.mock("@/lib/db", () => ({
  db: {
    classroom: {
      findUnique: mockClassroomFindUnique,
    },
  },
}));

describe("classroom analytics assignment stats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({ id: "teacher-1" });
  });

  it("normalizes checklist submission bitmasks into actual checklist points", async () => {
    mockClassroomFindUnique.mockResolvedValueOnce({
      academicConfig: {
        version: 1,
        academicYear: "2570",
        activeTermId: "term-1",
        terms: [{ id: "term-1", name: "ภาคเรียนที่ 1" }, { id: "term-2", name: "ภาคเรียนที่ 2" }],
        categories: [{ id: "work", name: "งาน", weight: 100 }],
        gradeBands: [{ label: "A", minPercent: 80 }, { label: "F", minPercent: 0 }],
        assignmentMappings: { "assignment-1": { termId: "term-1", categoryId: "work" } },
        missingScorePolicy: "exclude",
        calculationStatus: "active",
      },
      assignments: [
        {
          id: "assignment-1",
          name: "Checklist Work",
          type: "checklist",
          checklists: [
            { text: "A", points: 2 },
            { text: "B", points: 3 },
            { text: "C", points: 5 },
          ],
          maxScore: 10,
          passScore: 5,
          deadline: null,
          visible: true,
        },
      ],
      students: [
        {
          id: "student-1",
          name: "Alice",
          nickname: null,
          behaviorPoints: 0,
          attendance: "PRESENT",
          submissions: [{ assignmentId: "assignment-1", score: 0b011, submittedAt: new Date("2026-05-04T00:00:00.000Z"), content: null }],
          history: [],
          achievements: [],
        },
        {
          id: "student-2",
          name: "Bob",
          nickname: null,
          behaviorPoints: 0,
          attendance: "PRESENT",
          submissions: [{ assignmentId: "assignment-1", score: 0b100, submittedAt: new Date("2026-05-04T00:00:00.000Z"), content: null }],
          history: [],
          achievements: [],
        },
        {
          id: "student-3",
          name: "Cara",
          nickname: null,
          behaviorPoints: 0,
          attendance: "ABSENT",
          submissions: [],
          history: [],
          achievements: [],
        },
      ],
    });

    const route = await import("@/app/api/classrooms/[id]/analytics/route");
    const response = await route.GET({} as never, {
      params: Promise.resolve({ id: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.assignmentStats).toEqual([
      {
        id: "assignment-1",
        name: "Checklist Work",
        type: "checklist",
        maxScore: 10,
        passScore: 5,
        submittedCount: 2,
        totalStudents: 3,
        submissionRate: 67,
        avgScore: 5,
        passCount: 2,
        worksheetPendingReviewCount: 0,
        worksheetPendingSubmissionCount: 0,
        worksheetReviewedSubmissionCount: 0,
        worksheetReviewCompletionRate: 0,
        notSubmitted: [{ id: "student-3", name: "Cara" }],
        tracked: true,
      },
    ]);
    expect(body.academicSummary).toEqual({
      assignmentCount: 1,
      submissionRate: 67,
      classAveragePercent: 33.3,
      missingSubmissionCount: 1,
      pendingReviewCount: 0,
      studentsNeedingAttention: 1,
    });
    expect(body.academicStudentStats).toEqual([
      {
        id: "student-1",
        name: "Alice",
        nickname: null,
        submittedCount: 1,
        totalAssignments: 1,
        missingCount: 0,
        failedCount: 0,
        averagePercent: 50,
      },
      {
        id: "student-2",
        name: "Bob",
        nickname: null,
        submittedCount: 1,
        totalAssignments: 1,
        missingCount: 0,
        failedCount: 0,
        averagePercent: 50,
      },
      {
        id: "student-3",
        name: "Cara",
        nickname: null,
        submittedCount: 0,
        totalAssignments: 1,
        missingCount: 1,
        failedCount: 0,
        averagePercent: 0,
      },
    ]);
  });

  it("counts pending manual worksheet review items", async () => {
    mockClassroomFindUnique.mockResolvedValueOnce({
      academicConfig: {
        version: 1,
        academicYear: "2570",
        activeTermId: "term-1",
        terms: [{ id: "term-1", name: "ภาคเรียนที่ 1" }, { id: "term-2", name: "ภาคเรียนที่ 2" }],
        categories: [{ id: "work", name: "งาน", weight: 100 }],
        gradeBands: [{ label: "A", minPercent: 80 }, { label: "F", minPercent: 0 }],
        assignmentMappings: { "worksheet-1": { termId: "term-1", categoryId: "work" } },
        missingScorePolicy: "exclude",
        calculationStatus: "active",
      },
      assignments: [
        {
          id: "worksheet-1",
          name: "Worksheet Review",
          type: "worksheet",
          checklists: null,
          maxScore: 12,
          passScore: null,
          deadline: null,
          visible: true,
        },
      ],
      students: [
        {
          id: "student-1",
          name: "Alice",
          nickname: null,
          behaviorPoints: 0,
          attendance: "PRESENT",
          submissions: [
            {
              assignmentId: "worksheet-1",
              score: 6,
              submittedAt: new Date("2026-05-04T00:00:00.000Z"),
              content: JSON.stringify({
                mode: "worksheet",
                answers: {},
                itemResults: [
                  { itemId: "a", correct: null, score: 0, maxScore: 2, needsReview: true },
                  { itemId: "b", correct: true, score: 2, maxScore: 2, needsReview: false },
                ],
              }),
            },
          ],
          history: [],
          achievements: [],
        },
      ],
    });

    const route = await import("@/app/api/classrooms/[id]/analytics/route");
    const response = await route.GET({} as never, {
      params: Promise.resolve({ id: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.assignmentStats[0]).toEqual(
      expect.objectContaining({
        id: "worksheet-1",
        worksheetPendingReviewCount: 1,
        worksheetPendingSubmissionCount: 1,
        worksheetReviewedSubmissionCount: 0,
        worksheetReviewCompletionRate: 0,
      })
    );
    expect(body.academicSummary.pendingReviewCount).toBe(1);
  });
});
