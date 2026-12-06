import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { resolveAuthSecret } from "@/lib/env";

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const STATE_MAX_AGE_SECONDS = 10 * 60;

export const GOOGLE_SHEETS_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
] as const;

const GOOGLE_SCOPE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  email: ["email", "https://www.googleapis.com/auth/userinfo.email"],
};

type GoogleSheetsOAuthState = {
  userId: string;
  classroomId: string;
  nonce: string;
  exp: number;
};

type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  error?: string;
};

export type GoogleWorkspaceIdentity = {
  sub: string;
  email: string;
  email_verified?: boolean;
};

export type GoogleWorkspaceTokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date | null;
  scopes: string[];
  identity: GoogleWorkspaceIdentity;
};

export type RefreshedGoogleWorkspaceToken = {
  accessToken: string;
  expiresAt: Date | null;
  scopes: string[];
};

function oauthCredentials() {
  // Keep Sheets OAuth independent from the Google sign-in client. The legacy
  // aliases remain as a migration fallback for existing deployments.
  const clientId =
    process.env.GOOGLE_SHEETS_CLIENT_ID?.trim() ||
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.AUTH_GOOGLE_ID?.trim();
  const clientSecret =
    process.env.GOOGLE_SHEETS_CLIENT_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    process.env.AUTH_GOOGLE_SECRET?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
  const authSecret = resolveAuthSecret();
  if (!clientId || !clientSecret || !appUrl || !authSecret) return null;

  try {
    const origin = new URL(appUrl).origin;
    return {
      clientId,
      clientSecret,
      authSecret,
      redirectUri: `${origin}/api/integrations/google-sheets/callback`,
    };
  } catch {
    return null;
  }
}

export function isGoogleSheetsOAuthConfigured() {
  return oauthCredentials() !== null;
}

function stateSigningKey(secret: string) {
  return createHmac("sha256", secret).update("gamedu:google-sheets:state:v1").digest();
}

function tokenEncryptionKey(secret: string) {
  return createHmac("sha256", secret).update("gamedu:google-workspace:token:v1").digest();
}

export function encodeGoogleSheetsOAuthState(
  input: { userId: string; classroomId: string },
  now = Date.now()
) {
  const config = oauthCredentials();
  if (!config) throw new Error("GOOGLE_SHEETS_OAUTH_NOT_CONFIGURED");
  if (!OBJECT_ID_RE.test(input.userId) || !OBJECT_ID_RE.test(input.classroomId)) {
    throw new Error("GOOGLE_SHEETS_OAUTH_INVALID_CONTEXT");
  }
  const payload: GoogleSheetsOAuthState = {
    ...input,
    nonce: randomBytes(16).toString("base64url"),
    exp: Math.floor(now / 1000) + STATE_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", stateSigningKey(config.authSecret))
    .update(encoded)
    .digest("base64url");
  return `v1.${encoded}.${signature}`;
}

export function decodeGoogleSheetsOAuthState(value: string, now = Date.now()): GoogleSheetsOAuthState | null {
  const config = oauthCredentials();
  if (!config) return null;
  try {
    const [version, encoded, signature, ...rest] = value.split(".");
    if (version !== "v1" || !encoded || !signature || rest.length > 0) return null;
    const expected = createHmac("sha256", stateSigningKey(config.authSecret))
      .update(encoded)
      .digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<GoogleSheetsOAuthState>;
    if (
      typeof payload.userId !== "string" ||
      typeof payload.classroomId !== "string" ||
      typeof payload.nonce !== "string" ||
      typeof payload.exp !== "number" ||
      !OBJECT_ID_RE.test(payload.userId) ||
      !OBJECT_ID_RE.test(payload.classroomId) ||
      payload.nonce.length < 16 ||
      payload.exp < Math.floor(now / 1000)
    ) return null;
    return payload as GoogleSheetsOAuthState;
  } catch {
    return null;
  }
}

export function buildGoogleSheetsAuthorizationUrl(input: { userId: string; classroomId: string }) {
  const config = oauthCredentials();
  if (!config) throw new Error("GOOGLE_SHEETS_OAUTH_NOT_CONFIGURED");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("scope", GOOGLE_SHEETS_SCOPES.join(" "));
  url.searchParams.set("state", encodeGoogleSheetsOAuthState(input));
  return url.toString();
}

export function encryptGoogleWorkspaceToken(token: string) {
  const config = oauthCredentials();
  if (!config) throw new Error("GOOGLE_SHEETS_OAUTH_NOT_CONFIGURED");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenEncryptionKey(config.authSecret), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
  };
}

export function decryptGoogleWorkspaceToken(record: { ciphertext: string; iv: string; tag: string }) {
  const config = oauthCredentials();
  if (!config) throw new Error("GOOGLE_SHEETS_OAUTH_NOT_CONFIGURED");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    tokenEncryptionKey(config.authSecret),
    Buffer.from(record.iv, "base64url")
  );
  decipher.setAuthTag(Buffer.from(record.tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(record.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export async function exchangeGoogleSheetsAuthorizationCode(
  code: string,
  fetcher: typeof fetch = fetch
): Promise<GoogleWorkspaceTokens> {
  const config = oauthCredentials();
  if (!config) throw new Error("GOOGLE_SHEETS_OAUTH_NOT_CONFIGURED");
  const tokenResponse = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokenBody = await tokenResponse.json() as GoogleTokenResponse;
  if (!tokenResponse.ok || !tokenBody.access_token) {
    throw new Error(`GOOGLE_TOKEN_EXCHANGE_FAILED:${tokenBody.error ?? tokenResponse.status}`);
  }

  const identityResponse = await fetcher("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenBody.access_token}` },
  });
  const identity = await identityResponse.json() as Partial<GoogleWorkspaceIdentity>;
  if (
    !identityResponse.ok ||
    typeof identity.sub !== "string" ||
    typeof identity.email !== "string" ||
    identity.email_verified === false
  ) {
    throw new Error("GOOGLE_IDENTITY_LOOKUP_FAILED");
  }

  const scopes = (tokenBody.scope ?? "")
    .split(/\s+/)
    .map((scope) => scope.trim())
    .filter(Boolean);
  // Google can return the canonical userinfo URL even when the short OIDC
  // `email` scope was requested. Treat those values as equivalent while still
  // requiring the Sheets and Drive permissions exactly.
  const missingScope = GOOGLE_SHEETS_SCOPES.find((scope) => {
    const acceptedScopes = GOOGLE_SCOPE_ALIASES[scope] ?? [scope];
    return !acceptedScopes.some((acceptedScope) => scopes.includes(acceptedScope));
  });
  if (missingScope) throw new Error("GOOGLE_SHEETS_SCOPE_MISSING");

  return {
    accessToken: tokenBody.access_token,
    ...(tokenBody.refresh_token ? { refreshToken: tokenBody.refresh_token } : {}),
    expiresAt: typeof tokenBody.expires_in === "number"
      ? new Date(Date.now() + tokenBody.expires_in * 1000)
      : null,
    scopes,
    identity: identity as GoogleWorkspaceIdentity,
  };
}

export async function refreshGoogleWorkspaceAccessToken(
  refreshToken: string,
  fetcher: typeof fetch = fetch
): Promise<RefreshedGoogleWorkspaceToken> {
  const config = oauthCredentials();
  if (!config) throw new Error("GOOGLE_SHEETS_OAUTH_NOT_CONFIGURED");
  const response = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
    }),
  });
  const body = await response.json() as GoogleTokenResponse;
  if (!response.ok || !body.access_token) {
    throw new Error(`GOOGLE_TOKEN_REFRESH_FAILED:${body.error ?? response.status}`);
  }
  return {
    accessToken: body.access_token,
    expiresAt: typeof body.expires_in === "number"
      ? new Date(Date.now() + body.expires_in * 1000)
      : null,
    scopes: (body.scope ?? "").split(/\s+/).map((scope) => scope.trim()).filter(Boolean),
  };
}

export function classroomGoogleSheetsReturnUrl(classroomId: string, status: string) {
  return `/dashboard/classrooms/${classroomId}?tab=results&googleSheets=${encodeURIComponent(status)}`;
}
