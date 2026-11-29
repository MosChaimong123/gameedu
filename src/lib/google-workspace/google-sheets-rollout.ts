import { createAppErrorResponse } from "@/lib/api-error";

export function isGoogleSheetsGradebookEnabled(): boolean {
  return process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED === "true";
}

export function getGoogleSheetsPilotClassroomIds(): string[] {
  return [...new Set(
    (process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
  )];
}

export function isGoogleSheetsGradebookEnabledForClass(classroomId: string): boolean {
  if (!isGoogleSheetsGradebookEnabled()) return false;
  const pilotClassroomIds = getGoogleSheetsPilotClassroomIds();
  return pilotClassroomIds.includes("*") || pilotClassroomIds.includes(classroomId);
}

export function requireGoogleSheetsGradebookRollout(classroomId: string): Response | null {
  if (isGoogleSheetsGradebookEnabledForClass(classroomId)) return null;
  return createAppErrorResponse("NOT_FOUND", "Google Sheets gradebook is not enabled", 404);
}
