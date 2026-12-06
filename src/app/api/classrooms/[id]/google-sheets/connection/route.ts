import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createAppErrorResponse } from "@/lib/api-error";
import {
  buildGoogleSheetsAuthorizationUrl,
  decryptGoogleWorkspaceToken,
  isGoogleSheetsOAuthConfigured,
} from "@/lib/google-workspace/google-sheets-oauth";
import { logAuditEvent } from "@/lib/security/audit-log";
import {
  isGoogleSheetsGradebookEnabled,
  isGoogleSheetsGradebookEnabledForClass,
  requireGoogleSheetsGradebookRollout,
} from "@/lib/google-workspace/google-sheets-rollout";

async function requireOwnedClassroom(classroomId: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: createAppErrorResponse("AUTH_REQUIRED", "Unauthorized", 401) };
  const classroom = await db.classroom.findFirst({
    where: { id: classroomId, teacherId: session.user.id },
    select: { id: true },
  });
  if (!classroom) return { error: createAppErrorResponse("NOT_FOUND", "Classroom not found", 404) };
  return { userId: session.user.id };
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const access = await requireOwnedClassroom(id);
  if (access.error) return access.error;
  const enabled = isGoogleSheetsGradebookEnabled();
  const allowed = isGoogleSheetsGradebookEnabledForClass(id);
  const configured = isGoogleSheetsOAuthConfigured();
  const availabilityReason = !enabled
    ? "feature_disabled"
    : !allowed
      ? "classroom_not_in_pilot"
      : !configured
        ? "oauth_not_configured"
        : null;
  if (availabilityReason) {
    return Response.json({
      configured,
      connected: false,
      connection: null,
      availabilityReason,
    }, { headers: { "Cache-Control": "no-store" } });
  }
  const connection = await db.googleWorkspaceConnection.findUnique({
    where: { userId: access.userId },
    select: {
      email: true,
      scopes: true,
      status: true,
      lastValidatedAt: true,
      updatedAt: true,
    },
  });
  return Response.json(
    {
      configured: isGoogleSheetsOAuthConfigured(),
      connected: connection?.status === "ACTIVE",
      availabilityReason: null,
      connection: connection ? {
        email: connection.email,
        scopes: connection.scopes,
        status: connection.status,
        lastValidatedAt: connection.lastValidatedAt,
        updatedAt: connection.updatedAt,
      } : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const access = await requireOwnedClassroom(id);
  if (access.error) return access.error;
  if (!isGoogleSheetsOAuthConfigured()) {
    return createAppErrorResponse("INVALID_PAYLOAD", "Google Sheets OAuth is not configured", 503);
  }
  return Response.json({
    authorizationUrl: buildGoogleSheetsAuthorizationUrl({
      userId: access.userId,
      classroomId: id,
    }),
  });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rolloutError = requireGoogleSheetsGradebookRollout(id);
  if (rolloutError) return rolloutError;
  const access = await requireOwnedClassroom(id);
  if (access.error) return access.error;
  const connection = await db.googleWorkspaceConnection.findUnique({
    where: { userId: access.userId },
  });
  if (!connection) return Response.json({ ok: true, disconnected: false });

  try {
    const refreshToken = connection.refreshTokenCiphertext && connection.refreshTokenIv && connection.refreshTokenTag
      ? decryptGoogleWorkspaceToken({
          ciphertext: connection.refreshTokenCiphertext,
          iv: connection.refreshTokenIv,
          tag: connection.refreshTokenTag,
        })
      : null;
    const accessToken = decryptGoogleWorkspaceToken({
      ciphertext: connection.accessTokenCiphertext,
      iv: connection.accessTokenIv,
      tag: connection.accessTokenTag,
    });
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken ?? accessToken)}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(5_000),
    });
  } catch (error) {
    console.warn("[GOOGLE_SHEETS] Token revocation failed; removing the local connection", error);
  }

  await db.googleWorkspaceConnection.delete({ where: { userId: access.userId } });
  logAuditEvent({
    actorUserId: access.userId,
    action: "classroom.google_sheets.disconnected",
    category: "classroom",
    targetType: "classroom",
    targetId: id,
  });
  return Response.json({ ok: true, disconnected: true });
}
