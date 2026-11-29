import { timingSafeEqual } from "node:crypto";
import { createAppErrorResponse } from "@/lib/api-error";
import { logAuditEvent } from "@/lib/security/audit-log";
import { expireGoogleGradebookImportDrafts } from "@/lib/services/classroom-gradebook/expire-google-gradebook-import-drafts";

export const runtime = "nodejs";

function secretMatches(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const expected = process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET?.trim() ?? "";
  if (!expected) return createAppErrorResponse("INTERNAL_ERROR", "Google Sheets maintenance secret is not configured", 503);
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  const headerSecret = request.headers.get("x-cron-secret")?.trim() ?? "";
  if (!secretMatches(bearer, expected) && !secretMatches(headerSecret, expected)) {
    return createAppErrorResponse("FORBIDDEN", "Invalid maintenance secret", 403);
  }
  try {
    const result = await expireGoogleGradebookImportDrafts();
    logAuditEvent({
      action: "classroom.google_sheets.import_draft_maintenance",
      category: "classroom",
      targetType: "GradebookSheetImportDraft",
      metadata: { ...result, asOf: result.asOf.toISOString() },
    });
    return Response.json({ ok: true, ...result, asOf: result.asOf.toISOString() });
  } catch (error) {
    console.error("[GOOGLE_SHEETS_IMPORT_DRAFT_MAINTENANCE]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Import draft maintenance failed", 500);
  }
}

export async function GET() {
  return Response.json({
    ok: Boolean(process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET?.trim()),
    configured: Boolean(process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET?.trim()),
    asOf: new Date().toISOString(),
  });
}
