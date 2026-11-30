import { db } from "@/lib/db";
import {
  createGoogleGradebookSpreadsheet,
  getGoogleSpreadsheetMetadata,
  listAccessibleGoogleSpreadsheets,
} from "@/lib/google-workspace/google-workspace-client";
import { buildGoogleSheetGradebookPreview } from "@/lib/services/classroom-gradebook/build-google-sheet-preview";
import { parseClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

async function loadOwnedClassroom(classroomId: string, userId: string) {
  return db.classroom.findFirst({
    where: { id: classroomId, teacherId: userId },
    select: {
      id: true,
      name: true,
      academicConfig: true,
      assignments: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          type: true,
          maxScore: true,
          passScore: true,
          deadline: true,
          visible: true,
          checklists: true,
        },
      },
      students: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          nickname: true,
          order: true,
          submissions: { select: { assignmentId: true, score: true } },
        },
      },
      gradebookSheet: {
        select: {
          id: true,
          connectionId: true,
          spreadsheetId: true,
          spreadsheetTitle: true,
          spreadsheetUrl: true,
          sheetMetadata: true,
          syncRevision: true,
          lastSyncedSourceRevision: true,
          lastSyncedAt: true,
          status: true,
          updatedAt: true,
        },
      },
    },
  });
}

function serializeWorkbook(workbook: NonNullable<Awaited<ReturnType<typeof loadOwnedClassroom>>>["gradebookSheet"]) {
  if (!workbook) return null;
  return {
    id: workbook.id,
    spreadsheetId: workbook.spreadsheetId,
    title: workbook.spreadsheetTitle,
    url: workbook.spreadsheetUrl,
    sheets: workbook.sheetMetadata,
    syncRevision: workbook.syncRevision,
    lastSyncedSourceRevision: workbook.lastSyncedSourceRevision,
    lastSyncedAt: workbook.lastSyncedAt,
    status: workbook.status,
    updatedAt: workbook.updatedAt,
  };
}

export async function getClassroomGradebookWorkspace(input: {
  classroomId: string;
  userId: string;
  includeAvailableFiles?: boolean;
}) {
  const classroom = await loadOwnedClassroom(input.classroomId, input.userId);
  if (!classroom) return null;
  const connection = await db.googleWorkspaceConnection.findUnique({
    where: { userId: input.userId },
    select: { id: true, email: true, status: true },
  });
  const config = parseClassroomAcademicConfig(classroom.academicConfig);
  const preview = buildGoogleSheetGradebookPreview({
    classroomId: classroom.id,
    classroomName: classroom.name,
    assignments: classroom.assignments,
    students: classroom.students,
    config,
  });
  let availableSpreadsheets: Awaited<ReturnType<typeof listAccessibleGoogleSpreadsheets>> = [];
  let filesError: string | null = null;
  if (input.includeAvailableFiles && connection?.status === "ACTIVE") {
    try {
      availableSpreadsheets = await listAccessibleGoogleSpreadsheets(input.userId);
    } catch (error) {
      filesError = error instanceof Error ? error.message.split(":")[0] : "GOOGLE_FILE_LIST_FAILED";
    }
  }

  return {
    connected: connection?.status === "ACTIVE",
    connection: connection ? { email: connection.email, status: connection.status } : null,
    workbook: serializeWorkbook(classroom.gradebookSheet),
    availableSpreadsheets,
    filesError,
    preview,
  };
}

async function saveWorkbookLink(input: {
  classroomId: string;
  userId: string;
  connectionId: string;
  spreadsheet: {
    spreadsheetId: string;
    title: string;
    url: string;
    sheets: { id: number; title: string; index: number }[];
  };
}) {
  const classroom = await db.classroom.findFirst({
    where: { id: input.classroomId, teacherId: input.userId },
    select: { id: true },
  });
  if (!classroom) return null;
  return db.classroomGradebookSheet.upsert({
    where: { classroomId: input.classroomId },
    create: {
      classroomId: input.classroomId,
      connectionId: input.connectionId,
      spreadsheetId: input.spreadsheet.spreadsheetId,
      spreadsheetTitle: input.spreadsheet.title,
      spreadsheetUrl: input.spreadsheet.url,
      sheetMetadata: input.spreadsheet.sheets,
      status: "LINKED",
      lastErrorCode: null,
      syncLockKey: null,
      syncLockExpiresAt: null,
    },
    update: {
      connectionId: input.connectionId,
      spreadsheetId: input.spreadsheet.spreadsheetId,
      spreadsheetTitle: input.spreadsheet.title,
      spreadsheetUrl: input.spreadsheet.url,
      sheetMetadata: input.spreadsheet.sheets,
      syncRevision: 0,
      lastSyncedSourceRevision: null,
      lastSyncedAt: null,
      status: "LINKED",
      lastErrorCode: null,
      syncLockKey: null,
      syncLockExpiresAt: null,
    },
  });
}

export async function createAndLinkClassroomGradebook(input: {
  classroomId: string;
  userId: string;
  title: string;
}) {
  const owned = await db.classroom.findFirst({
    where: { id: input.classroomId, teacherId: input.userId },
    select: { id: true },
  });
  if (!owned) return null;
  const created = await createGoogleGradebookSpreadsheet(input.userId, input.title);
  return saveWorkbookLink({ ...input, ...created });
}

export async function linkExistingClassroomGradebook(input: {
  classroomId: string;
  userId: string;
  spreadsheetId: string;
}) {
  const owned = await db.classroom.findFirst({
    where: { id: input.classroomId, teacherId: input.userId },
    select: { id: true },
  });
  if (!owned) return null;
  const selected = await getGoogleSpreadsheetMetadata(input.userId, input.spreadsheetId);
  return saveWorkbookLink({ ...input, ...selected });
}

export async function unlinkClassroomGradebook(classroomId: string, userId: string) {
  const classroom = await db.classroom.findFirst({
    where: { id: classroomId, teacherId: userId },
    select: { id: true },
  });
  if (!classroom) return null;
  const result = await db.classroomGradebookSheet.deleteMany({ where: { classroomId } });
  return { unlinked: result.count > 0 };
}

export async function getClassroomGradebookSyncHistory(input: {
  classroomId: string;
  userId: string;
  limit?: number;
}) {
  const classroom = await db.classroom.findFirst({
    where: { id: input.classroomId, teacherId: input.userId },
    select: { gradebookSheet: { select: { id: true } } },
  });
  if (!classroom) return null;
  if (!classroom.gradebookSheet) return [];

  const limit = Math.min(Math.max(input.limit ?? 10, 1), 25);
  return db.gradebookSheetSyncJob.findMany({
    where: { workbookId: classroom.gradebookSheet.id },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      sourceRevision: true,
      targetRevision: true,
      status: true,
      attempts: true,
      lastErrorCode: true,
      startedAt: true,
      completedAt: true,
      createdAt: true,
    },
  });
}
