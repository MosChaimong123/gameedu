import { createHash } from "node:crypto";
import { getClassroomGradebookWorkspace } from "@/lib/api-handlers/classroom-gradebook-sheet/handler";
import { readGoogleGradebookSnapshot } from "@/lib/google-workspace/google-workspace-client";

type SheetCell = string | number | boolean | null | undefined;
type ChangeKind = "ADDED" | "CHANGED" | "DELETED";

function textCell(value: SheetCell) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function scoreCell(value: SheetCell): { ok: true; value: number | null } | { ok: false } {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) {
    return { ok: true, value: null };
  }
  if (typeof value === "number" && Number.isFinite(value)) return { ok: true, value };
  if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim())) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return { ok: true, value: parsed };
  }
  return { ok: false };
}

function sameScore(left: number | null, right: number | null) {
  if (left === null || right === null) return left === right;
  return Math.abs(left - right) < 1e-9;
}

export async function previewGoogleGradebookImport(input: {
  classroomId: string;
  userId: string;
}) {
  const workspace = await getClassroomGradebookWorkspace({
    classroomId: input.classroomId,
    userId: input.userId,
    includeAvailableFiles: false,
  });
  if (!workspace) return { ok: false as const, code: "CLASSROOM_NOT_FOUND" };
  if (!workspace.connected) return { ok: false as const, code: "GOOGLE_WORKSPACE_NOT_CONNECTED" };
  if (!workspace.workbook) return { ok: false as const, code: "GRADEBOOK_WORKBOOK_NOT_LINKED" };

  const sheet = await readGoogleGradebookSnapshot(
    input.userId,
    workspace.workbook.spreadsheetId
  );
  const scoreHeader = sheet.scores[0] ?? [];
  const assignmentHeader = sheet.assignments[0] ?? [];
  if (
    textCell(scoreHeader[0]) !== "StudentID" ||
    textCell(scoreHeader[1]) !== "Number" ||
    textCell(scoreHeader[2]) !== "Name" ||
    textCell(scoreHeader[3]) !== "Nickname" ||
    textCell(assignmentHeader[0]) !== "AssignmentID" ||
    textCell(assignmentHeader[1]) !== "Name"
  ) {
    return { ok: false as const, code: "GRADEBOOK_SHEET_SCHEMA_INVALID" };
  }

  const metadata = new Map(
    sheet.metadata.flatMap((row) => textCell(row[0]) ? [[textCell(row[0]), textCell(row[1])]] : [])
  );
  if (metadata.get("ClassroomID") !== input.classroomId || metadata.get("SchemaVersion") !== "1") {
    return { ok: false as const, code: "GRADEBOOK_SHEET_IDENTITY_MISMATCH" };
  }

  const currentAssignments = new Map(workspace.preview.columns.map((column) => [column.assignmentId, column]));
  const currentStudents = new Map(workspace.preview.rows.map((row) => [row.studentId, row]));
  const issues: {
    code: string;
    row?: number;
    column?: number;
    studentId?: string;
    studentName?: string;
    assignmentId?: string;
    assignmentName?: string;
    sheetValue?: SheetCell;
  }[] = [];
  const seenAssignmentIds = new Set<string>();
  const assignmentColumns = sheet.assignments.slice(1).map((row, index) => {
    const assignmentId = textCell(row[0]);
    const sheetName = textCell(row[1]);
    const column = currentAssignments.get(assignmentId) ?? null;
    const sheetColumn = index + 5;
    let valid = true;
    if (!assignmentId) {
      issues.push({ code: "ASSIGNMENT_ID_MISSING", row: index + 2, column: 1, assignmentName: sheetName });
      valid = false;
    } else if (seenAssignmentIds.has(assignmentId)) {
      issues.push({ code: "ASSIGNMENT_ID_DUPLICATE", row: index + 2, assignmentId, assignmentName: sheetName });
      valid = false;
    } else if (!column) {
      issues.push({ code: "ASSIGNMENT_UNKNOWN", row: index + 2, assignmentId, assignmentName: sheetName });
      valid = false;
    } else if (column.importMode === "READ_ONLY") {
      issues.push({ code: "ASSIGNMENT_IMPORT_UNSUPPORTED", row: index + 2, assignmentId, assignmentName: column.name });
      valid = false;
    } else if (textCell(scoreHeader[sheetColumn - 1]) !== sheetName || sheetName !== column.name) {
      issues.push({ code: "ASSIGNMENT_HEADER_MISMATCH", column: sheetColumn, assignmentId, assignmentName: column.name, sheetValue: scoreHeader[sheetColumn - 1] });
      valid = false;
    }
    if (assignmentId) seenAssignmentIds.add(assignmentId);
    return { assignmentId, column, sheetColumn, valid };
  });
  for (const assignmentId of currentAssignments.keys()) {
    if (!seenAssignmentIds.has(assignmentId)) {
      issues.push({ code: "ASSIGNMENT_COLUMN_MISSING", assignmentId, assignmentName: currentAssignments.get(assignmentId)?.name });
    }
  }

  const changes: {
    kind: ChangeKind;
    studentId: string;
    studentName: string;
    assignmentId: string;
    assignmentName: string;
    previousScore: number | null;
    sheetScore: number | null;
    maxScore: number;
      importMode: "SCORE";
  }[] = [];
  const seenStudentIds = new Set<string>();
  let unchangedCount = 0;

  sheet.scores.slice(1).forEach((row, rowIndex) => {
    const sheetRow = rowIndex + 2;
    const studentId = textCell(row[0]);
    if (!studentId) {
      if (row.some((cell) => textCell(cell) !== "")) issues.push({ code: "STUDENT_ID_MISSING", row: sheetRow, column: 1, studentName: textCell(row[2]) });
      return;
    }
    if (seenStudentIds.has(studentId)) {
      issues.push({ code: "STUDENT_ID_DUPLICATE", row: sheetRow, studentId, studentName: textCell(row[2]) });
      return;
    }
    seenStudentIds.add(studentId);
    const student = currentStudents.get(studentId);
    if (!student) {
      issues.push({ code: "STUDENT_UNKNOWN", row: sheetRow, studentId, studentName: textCell(row[2]) });
      return;
    }
    const currentScores = new Map(student.scores.map((score) => [score.assignmentId, score.score]));
    assignmentColumns.forEach(({ assignmentId, column, sheetColumn, valid }) => {
      if (!assignmentId || !column || !valid) return;
      const parsed = scoreCell(row[sheetColumn - 1]);
      if (!parsed.ok) {
        issues.push({ code: "SCORE_INVALID", row: sheetRow, column: sheetColumn, studentId, studentName: student.name, assignmentId, assignmentName: column.name, sheetValue: row[sheetColumn - 1] });
        return;
      }
      if (parsed.value !== null && (parsed.value < 0 || parsed.value > column.maxScore)) {
        issues.push({ code: "SCORE_OUT_OF_RANGE", row: sheetRow, column: sheetColumn, studentId, studentName: student.name, assignmentId, assignmentName: column.name, sheetValue: parsed.value });
        return;
      }
      const previousScore = currentScores.get(assignmentId) ?? null;
      if (sameScore(previousScore, parsed.value)) {
        unchangedCount += 1;
        return;
      }
      const kind: ChangeKind = previousScore === null
        ? "ADDED"
        : parsed.value === null
          ? "DELETED"
          : "CHANGED";
      changes.push({
        kind,
        studentId,
        studentName: student.name,
        assignmentId,
        assignmentName: column.name,
        previousScore,
        sheetScore: parsed.value,
        maxScore: column.maxScore,
        importMode: "SCORE",
      });
    });
  });
  for (const [studentId, student] of currentStudents) {
    if (!seenStudentIds.has(studentId)) issues.push({ code: "STUDENT_ROW_MISSING", studentId, studentName: student.name });
  }

  const counts = {
    added: changes.filter((change) => change.kind === "ADDED").length,
    changed: changes.filter((change) => change.kind === "CHANGED").length,
    deleted: changes.filter((change) => change.kind === "DELETED").length,
    unknown: issues.length,
    unchanged: unchangedCount,
  };
  const diffRevision = createHash("sha256")
    .update(JSON.stringify({ current: workspace.preview.sourceRevision, sheet }), "utf8")
    .digest("hex");

  return {
    ok: true as const,
    workbookId: workspace.workbook.id,
    preview: {
      diffRevision,
      generatedAt: new Date().toISOString(),
      currentSourceRevision: workspace.preview.sourceRevision,
      academicYear: workspace.preview.academicYear,
      term: workspace.preview.term,
      remoteSourceRevision: metadata.get("SourceRevision") ?? null,
      lastExportedSourceRevision: workspace.workbook.lastSyncedSourceRevision,
      counts,
      changes: changes.slice(0, 500),
      issues: issues.slice(0, 500),
      truncated: changes.length > 500 || issues.length > 500,
      canApply: false,
    },
  };
}
