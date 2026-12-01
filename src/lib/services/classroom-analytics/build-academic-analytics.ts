import { checklistCheckedScore } from "@/lib/academic-score";
import { dbAssignmentTypeToFormType } from "@/lib/assignment-type";
import type { ClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

type AcademicAssignment = {
  id: string;
  type: string | null;
  maxScore: number | null;
  passScore: number | null;
  deadline?: Date | null;
  checklists?: unknown;
};

type AcademicStudent = {
  id: string;
  name: string;
  nickname: string | null;
  submissions: { assignmentId: string; score: number }[];
};

function normalizedScore(assignment: AcademicAssignment, rawScore: number) {
  const score = dbAssignmentTypeToFormType(assignment.type) === "checklist"
    ? checklistCheckedScore(rawScore, assignment.checklists as never)
    : rawScore;
  const maxScore = assignment.maxScore ?? 0;
  return {
    score,
    percent: maxScore > 0 ? Math.max(0, Math.min(100, (score / maxScore) * 100)) : null,
  };
}

function shouldCountMissingAsZero(
  assignment: AcademicAssignment,
  missingScorePolicy: ClassroomAcademicConfig["missingScorePolicy"],
  asOf: Date
) {
  if ((assignment.maxScore ?? 0) <= 0) return false;
  if (missingScorePolicy === "zero") return true;
  // Under the "exclude until due" policy, future work must not lower a
  // student's grade. Work without a deadline is already available for
  // grading, so a missing submission counts as zero.
  return !assignment.deadline || assignment.deadline.getTime() <= asOf.getTime();
}

export function buildClassroomAcademicAnalytics({
  assignments,
  students,
  pendingReviewCount,
  config,
  asOf = new Date(),
}: {
  assignments: AcademicAssignment[];
  students: AcademicStudent[];
  pendingReviewCount: number;
  config: ClassroomAcademicConfig;
  asOf?: Date;
}) {
  const trackedAssignments = assignments.filter((assignment) => {
    const mapping = config.assignmentMappings[assignment.id];
    return mapping?.termId === config.activeTermId;
  });
  const academicStudentStats = students.map((student) => {
    let normalizedPercentTotal = 0;
    let normalizedScoreCount = 0;
    let submittedCount = 0;
    let failedCount = 0;

    for (const assignment of trackedAssignments) {
      const submission = student.submissions.find((entry) => entry.assignmentId === assignment.id);
      if (!submission) {
        if (shouldCountMissingAsZero(assignment, config.missingScorePolicy, asOf)) {
          normalizedScoreCount += 1;
        }
        continue;
      }
      const normalized = normalizedScore(assignment, submission.score);
      submittedCount += 1;
      if (normalized.percent !== null) {
        normalizedPercentTotal += normalized.percent;
        normalizedScoreCount += 1;
      }
      if (assignment.passScore !== null && assignment.passScore !== undefined && normalized.score < assignment.passScore) {
        failedCount += 1;
      }
    }

    return {
      id: student.id,
      name: student.name,
      nickname: student.nickname,
      submittedCount,
      totalAssignments: trackedAssignments.length,
      missingCount: Math.max(0, trackedAssignments.length - submittedCount),
      failedCount,
      averagePercent: normalizedScoreCount > 0
        ? Math.round((normalizedPercentTotal / normalizedScoreCount) * 10) / 10
        : 0,
    };
  });

  const normalizedScores = students.flatMap((student) =>
    trackedAssignments.flatMap((assignment) => {
      const submission = student.submissions.find((entry) => entry.assignmentId === assignment.id);
      if (!submission) {
        return shouldCountMissingAsZero(assignment, config.missingScorePolicy, asOf) ? [0] : [];
      }
      const percent = normalizedScore(assignment, submission.score).percent;
      return percent === null ? [] : [percent];
    })
  );
  const totalExpectedSubmissions = trackedAssignments.length * students.length;
  const totalSubmitted = academicStudentStats.reduce((sum, student) => sum + student.submittedCount, 0);

  const mappedAssignments = trackedAssignments;
  const gradeBands = [...config.gradeBands].sort((a, b) => b.minPercent - a.minPercent);
  const gradeStudents = students.map((student) => {
    let weightedTotal = 0;
    let appliedWeight = 0;
    const categoryBreakdown = config.categories.map((category) => {
      const categoryAssignments = mappedAssignments.filter(
        (assignment) => config.assignmentMappings[assignment.id]?.categoryId === category.id
      );
      const percents = categoryAssignments.flatMap((assignment) => {
        const submission = student.submissions.find((entry) => entry.assignmentId === assignment.id);
        if (!submission) {
          return shouldCountMissingAsZero(assignment, config.missingScorePolicy, asOf) ? [0] : [];
        }
        const percent = normalizedScore(assignment, submission.score).percent;
        return percent === null ? [] : [percent];
      });
      const percent = percents.length > 0
        ? Math.round((percents.reduce((sum, score) => sum + score, 0) / percents.length) * 10) / 10
        : null;
      if (percent !== null && categoryAssignments.length > 0) {
        weightedTotal += percent * category.weight;
        appliedWeight += category.weight;
      }
      return {
        categoryId: category.id,
        name: category.name,
        weight: category.weight,
        assignmentCount: categoryAssignments.length,
        percent,
      };
    });
    const weightedPercent = appliedWeight > 0
      ? Math.round((weightedTotal / appliedWeight) * 10) / 10
      : null;
    const gradeLabel = weightedPercent === null
      ? null
      : gradeBands.find((band) => weightedPercent >= band.minPercent)?.label ?? null;
    const missingMappedCount = mappedAssignments.filter(
      (assignment) => !student.submissions.some((submission) => submission.assignmentId === assignment.id)
    ).length;

    return {
      id: student.id,
      name: student.name,
      weightedPercent,
      gradeLabel,
      missingMappedCount,
      categoryBreakdown,
    };
  });
  const weightedScores = gradeStudents.flatMap((student) =>
    student.weightedPercent === null ? [] : [student.weightedPercent]
  );
  const gradePreview = {
    status: config.calculationStatus,
    missingScorePolicy: config.missingScorePolicy,
    activeTermId: config.activeTermId,
    mappedAssignmentCount: mappedAssignments.length,
    unmappedAssignmentCount: Math.max(0, assignments.length - mappedAssignments.length),
    classAveragePercent: weightedScores.length > 0
      ? Math.round((weightedScores.reduce((sum, score) => sum + score, 0) / weightedScores.length) * 10) / 10
      : null,
    students: gradeStudents,
  };

  return {
    academicSummary: {
      assignmentCount: trackedAssignments.length,
      submissionRate: totalExpectedSubmissions > 0
        ? Math.round((totalSubmitted / totalExpectedSubmissions) * 100)
        : 0,
      classAveragePercent: normalizedScores.length > 0
        ? Math.round((normalizedScores.reduce((sum, score) => sum + score, 0) / normalizedScores.length) * 10) / 10
        : 0,
      missingSubmissionCount: Math.max(0, totalExpectedSubmissions - totalSubmitted),
      pendingReviewCount,
      studentsNeedingAttention: academicStudentStats.filter(
        (student) => student.missingCount > 0 || student.failedCount > 0
      ).length,
    },
    academicStudentStats,
    gradePreview,
  };
}
