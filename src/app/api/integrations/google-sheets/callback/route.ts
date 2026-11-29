import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { resolvePublicAppOrigin } from "@/lib/billing/resolve-public-url";
import {
  classroomGoogleSheetsReturnUrl,
  decodeGoogleSheetsOAuthState,
  encryptGoogleWorkspaceToken,
  exchangeGoogleSheetsAuthorizationCode,
} from "@/lib/google-workspace/google-sheets-oauth";
import { logAuditEvent } from "@/lib/security/audit-log";
import { isGoogleSheetsGradebookEnabledForClass } from "@/lib/google-workspace/google-sheets-rollout";

function redirectToClassroom(classroomId: string, status: string) {
  return NextResponse.redirect(
    new URL(classroomGoogleSheetsReturnUrl(classroomId, status), resolvePublicAppOrigin())
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = decodeGoogleSheetsOAuthState(url.searchParams.get("state") ?? "");
  if (!state) return NextResponse.redirect(new URL("/dashboard?googleSheets=invalid_state", resolvePublicAppOrigin()));
  if (!isGoogleSheetsGradebookEnabledForClass(state.classroomId)) {
    return redirectToClassroom(state.classroomId, "disabled");
  }

  const session = await auth();
  if (!session?.user?.id || session.user.id !== state.userId) {
    return redirectToClassroom(state.classroomId, "session_mismatch");
  }
  const classroom = await db.classroom.findFirst({
    where: { id: state.classroomId, teacherId: session.user.id },
    select: { id: true },
  });
  if (!classroom) return redirectToClassroom(state.classroomId, "forbidden");
  if (url.searchParams.get("error")) return redirectToClassroom(state.classroomId, "denied");
  const code = url.searchParams.get("code");
  if (!code) return redirectToClassroom(state.classroomId, "missing_code");

  try {
    const tokens = await exchangeGoogleSheetsAuthorizationCode(code);
    const accessToken = encryptGoogleWorkspaceToken(tokens.accessToken);
    const refreshToken = tokens.refreshToken
      ? encryptGoogleWorkspaceToken(tokens.refreshToken)
      : null;
    const existing = await db.googleWorkspaceConnection.findUnique({
      where: { userId: session.user.id },
      select: {
        refreshTokenCiphertext: true,
        refreshTokenIv: true,
        refreshTokenTag: true,
      },
    });
    if (!tokens.refreshToken && !existing?.refreshTokenCiphertext) {
      throw new Error("GOOGLE_REFRESH_TOKEN_MISSING");
    }
    const preservedRefreshToken = refreshToken ? {
      refreshTokenCiphertext: refreshToken.ciphertext,
      refreshTokenIv: refreshToken.iv,
      refreshTokenTag: refreshToken.tag,
    } : existing?.refreshTokenCiphertext && existing.refreshTokenIv && existing.refreshTokenTag ? {
      refreshTokenCiphertext: existing.refreshTokenCiphertext,
      refreshTokenIv: existing.refreshTokenIv,
      refreshTokenTag: existing.refreshTokenTag,
    } : {};

    await db.googleWorkspaceConnection.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        googleAccountId: tokens.identity.sub,
        email: tokens.identity.email.trim().toLowerCase(),
        scopes: tokens.scopes,
        accessTokenCiphertext: accessToken.ciphertext,
        accessTokenIv: accessToken.iv,
        accessTokenTag: accessToken.tag,
        ...preservedRefreshToken,
        accessTokenExpiresAt: tokens.expiresAt,
        status: "ACTIVE",
        lastValidatedAt: new Date(),
        lastErrorCode: null,
      },
      update: {
        googleAccountId: tokens.identity.sub,
        email: tokens.identity.email.trim().toLowerCase(),
        scopes: tokens.scopes,
        accessTokenCiphertext: accessToken.ciphertext,
        accessTokenIv: accessToken.iv,
        accessTokenTag: accessToken.tag,
        ...preservedRefreshToken,
        accessTokenExpiresAt: tokens.expiresAt,
        status: "ACTIVE",
        lastValidatedAt: new Date(),
        lastErrorCode: null,
      },
    });
    logAuditEvent({
      actorUserId: session.user.id,
      action: "classroom.google_sheets.connected",
      category: "classroom",
      targetType: "classroom",
      targetId: state.classroomId,
      metadata: { googleEmail: tokens.identity.email.trim().toLowerCase() },
    });
    return redirectToClassroom(state.classroomId, "connected");
  } catch (error) {
    console.error("[GOOGLE_SHEETS] OAuth callback failed", error);
    logAuditEvent({
      actorUserId: session.user.id,
      action: "classroom.google_sheets.connection_failed",
      category: "classroom",
      status: "error",
      reason: error instanceof Error ? error.message.split(":")[0] : "unknown_error",
      targetType: "classroom",
      targetId: state.classroomId,
    });
    return redirectToClassroom(state.classroomId, "failed");
  }
}
