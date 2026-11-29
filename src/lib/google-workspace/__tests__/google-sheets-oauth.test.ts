import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GOOGLE_SHEETS_SCOPES,
  buildGoogleSheetsAuthorizationUrl,
  decodeGoogleSheetsOAuthState,
  decryptGoogleWorkspaceToken,
  encodeGoogleSheetsOAuthState,
  encryptGoogleWorkspaceToken,
  exchangeGoogleSheetsAuthorizationCode,
} from "@/lib/google-workspace/google-sheets-oauth";

const originalEnv = { ...process.env };
const userId = "64b64c88e4b0f5a2a7f21c11";
const classroomId = "64b64c88e4b0f5a2a7f21c12";

describe("Google Sheets OAuth foundation", () => {
  beforeEach(() => {
    process.env.GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret";
    process.env.AUTH_SECRET = "auth-secret-with-enough-entropy-for-tests";
    process.env.NEXT_PUBLIC_APP_URL = "https://www.teachplayedu.com";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("signs short-lived classroom state and rejects tampering or expiry", () => {
    const state = encodeGoogleSheetsOAuthState({ userId, classroomId }, 1_000_000);
    expect(decodeGoogleSheetsOAuthState(state, 1_000_000)).toEqual(expect.objectContaining({ userId, classroomId }));
    expect(decodeGoogleSheetsOAuthState(`${state}x`, 1_000_000)).toBeNull();
    expect(decodeGoogleSheetsOAuthState(state, 2_000_000)).toBeNull();
  });

  it("builds an offline-consent URL with Sheets and app-file Drive scopes", () => {
    const url = new URL(buildGoogleSheetsAuthorizationUrl({ userId, classroomId }));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("redirect_uri")).toBe("https://www.teachplayedu.com/api/integrations/google-sheets/callback");
    expect(url.searchParams.get("scope")?.split(" ")).toEqual(expect.arrayContaining([...GOOGLE_SHEETS_SCOPES]));
  });

  it("encrypts Google tokens with authenticated encryption", () => {
    const encrypted = encryptGoogleWorkspaceToken("refresh-token-secret");
    expect(encrypted.ciphertext).not.toContain("refresh-token-secret");
    expect(decryptGoogleWorkspaceToken(encrypted)).toBe("refresh-token-secret");
  });

  it("exchanges the code and verifies the granted identity and scopes", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        access_token: "access-token",
        refresh_token: "refresh-token",
        expires_in: 3600,
        scope: GOOGLE_SHEETS_SCOPES.join(" "),
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        sub: "google-user-1",
        email: "teacher@example.com",
        email_verified: true,
      }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await exchangeGoogleSheetsAuthorizationCode("authorization-code", fetcher);
    expect(result).toEqual(expect.objectContaining({
      accessToken: "access-token",
      refreshToken: "refresh-token",
      identity: expect.objectContaining({ email: "teacher@example.com" }),
    }));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("accepts Google's canonical userinfo.email alias for the requested email scope", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        access_token: "access-token",
        refresh_token: "refresh-token",
        expires_in: 3600,
        scope: [
          "openid",
          "https://www.googleapis.com/auth/userinfo.email",
          "https://www.googleapis.com/auth/spreadsheets",
          "https://www.googleapis.com/auth/drive.file",
        ].join(" "),
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        sub: "google-user-1",
        email: "teacher@example.com",
        email_verified: true,
      }), { status: 200, headers: { "Content-Type": "application/json" } }));

    await expect(exchangeGoogleSheetsAuthorizationCode("authorization-code", fetcher))
      .resolves.toEqual(expect.objectContaining({
        accessToken: "access-token",
        identity: expect.objectContaining({ email: "teacher@example.com" }),
      }));
  });

  it("rejects a grant that omits required spreadsheet permissions", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        access_token: "access-token",
        expires_in: 3600,
        scope: "openid email",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        sub: "google-user-1",
        email: "teacher@example.com",
        email_verified: true,
      }), { status: 200, headers: { "Content-Type": "application/json" } }));

    await expect(exchangeGoogleSheetsAuthorizationCode("authorization-code", fetcher))
      .rejects.toThrow("GOOGLE_SHEETS_SCOPE_MISSING");
  });
});
