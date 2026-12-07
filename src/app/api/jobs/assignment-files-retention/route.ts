import { timingSafeEqual } from "node:crypto";
import { createAppErrorResponse } from "@/lib/api-error";
import { cleanupExpiredAssignmentFiles } from "@/lib/storage/assignment-file-retention";

export const runtime = "nodejs";

function secretMatches(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const expected = process.env.ASSIGNMENT_FILE_CLEANUP_SECRET?.trim() ?? "";
  if (!expected) return createAppErrorResponse("INTERNAL_ERROR", "Assignment file cleanup secret is not configured", 503);
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  const headerSecret = request.headers.get("x-cron-secret")?.trim() ?? "";
  if (!secretMatches(bearer, expected) && !secretMatches(headerSecret, expected)) {
    return createAppErrorResponse("FORBIDDEN", "Invalid maintenance secret", 403);
  }
  try {
    const result = await cleanupExpiredAssignmentFiles();
    return Response.json({ ok: true, ...result, asOf: result.asOf.toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[ASSIGNMENT_FILE_RETENTION_CLEANUP]", error);
    return createAppErrorResponse("INTERNAL_ERROR", "Assignment file cleanup failed", 500);
  }
}
