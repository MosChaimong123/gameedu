import { createHash } from "node:crypto";
import { checklistCheckedScore } from "@/lib/academic-score";
import { dbAssignmentTypeToFormType } from "@/lib/assignment-type";
import { buildClassroomAcademicAnalytics } from "@/lib/services/classroom-analytics/build-academic-analytics";
import type { ClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

type PreviewAssignment = {
  id: string;
  name: string;
  type: string | null;
  maxScore: number | null;
  passScore: number | null;
  deadline?: Date | null;
  visible: boolean | null;
  checklists?: unknown;
};

type PreviewStudent = {
  id: string;
  name: string;
  nickname: string | null;
  order: number;
  submissions: { assignmentId: string; score: number }[];
};

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalize(entry)])
    );
  }
  return value;
}

function revisionOf(value: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(canonicalize(value)), "utf8")
    .digest("hex");
}

export function buildGoogleSheetGradebookPreview({
  classroomId,
  classroomName,
  assignments,
  students,
  config,
}: {
  classroomId: string;
  classroomName: string;
  assignments: PreviewAssignment[];
  students: PreviewStudent[];
  config: ClassroomAcademicConfig;
}) {
  const visibleAssignments = assignments.filter((assignment) => assignment.visible !== false);
  const analytics = buildClassroomAcademicAnalytics({
    assignments: visibleAssignments,
    students,
    pendingReviewCount: 0,
    config,
  });
  // The teacher explicitly controls which work belongs in the active-term
  // gradebook. Untracked work must not create missing-work columns or alerts.
  const exportedAssignments = visibleAssignments.filter(
    (assignment) => config.assignmentMappings[assignment.id]?.termId === config.activeTermId
  );
  const activeTerm = config.terms.find((term) => term.id === config.activeTermId);
  const columns = exportedAssignments.map((assignment) => {
    const mapping = config.assignmentMappings[assignment.id];
    const category = config.categories.find((entry) => entry.id === mapping?.categoryId);
    return {
      assignmentId: assignment.id,
      name: assignment.name,
      importMode: dbAssignmentTypeToFormType(assignment.type) === "score" ? "SCORE" as const : "READ_ONLY" as const,
      categoryId: mapping?.categoryId ?? null,
      categoryName: category?.name ?? "",
      maxScore: assignment.maxScore ?? 0,
    };
  });
  const gradeByStudent = new Map(
    analytics.gradePreview.students.map((student) => [student.id, student])
  );
  const rows = [...students]
    .sort((left, right) => left.order - right.order || left.name.localeCompare(right.name))
    .map((student) => {
      const grade = gradeByStudent.get(student.id);
      const scores = exportedAssignments.map((assignment) => {
        const submission = student.submissions.find((entry) => entry.assignmentId === assignment.id);
        if (!submission) return { assignmentId: assignment.id, score: null };
        return {
          assignmentId: assignment.id,
          score: dbAssignmentTypeToFormType(assignment.type) === "checklist"
            ? checklistCheckedScore(submission.score, assignment.checklists as never)
            : submission.score,
        };
      });
      return {
        studentId: student.id,
        // Roster order is zero-based internally; the exported Number column is
        // a student-facing class number and should start at one.
        order: student.order + 1,
        name: student.name,
        nickname: student.nickname,
        scores,
        weightedPercent: grade?.weightedPercent ?? null,
        gradeLabel: grade?.gradeLabel ?? null,
        missingMappedCount: grade?.missingMappedCount ?? 0,
      };
    });
  const blockingReasons = [
    ...(exportedAssignments.length === 0 ? ["NO_ASSIGNMENTS"] : []),
  ];
  const source = {
    classroomId,
    academicConfig: config,
    columns,
    rows,
  };

  return {
    ready: blockingReasons.length === 0,
    blockingReasons,
    sourceRevision: revisionOf(source),
    generatedAt: new Date().toISOString(),
    classroom: { id: classroomId, name: classroomName },
    academicYear: config.academicYear,
    term: activeTerm ? { id: activeTerm.id, name: activeTerm.name } : null,
    formulaStatus: config.calculationStatus,
    missingScorePolicy: config.missingScorePolicy,
    mappedAssignmentCount: exportedAssignments.length,
    classAveragePercent: analytics.gradePreview.classAveragePercent,
    columns,
    rows,
  };
}
