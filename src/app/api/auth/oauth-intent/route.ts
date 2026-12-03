import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthSecret } from "@/lib/env";
import { encodeOAuthRoleIntent, OAUTH_ROLE_INTENT_COOKIE } from "@/lib/auth/oauth-role-intent-cookie";
import { createAppErrorResponse } from "@/lib/api-error";
import {
    consumeRateLimitWithStore,
    createRateLimitResponse,
    getRequestClientIdentifier,
} from "@/lib/security/rate-limit";

const bodySchema = z.object({
    role: z.enum(["TEACHER", "STUDENT"]),
    mode: z.enum(["signup", "login"]).default("login"),
});

export async function POST(req: Request) {
    const secret = resolveAuthSecret();
    if (!secret) {
        return createAppErrorResponse("INTERNAL_ERROR", "Auth not configured", 500);
    }

    const clientIdentifier = getRequestClientIdentifier(req);
    const [clientLimit, globalLimit] = await Promise.all([
        consumeRateLimitWithStore({
            bucket: "auth:oauth-intent:ip",
            key: clientIdentifier,
            limit: 30,
            windowMs: 60_000,
        }),
        consumeRateLimitWithStore({
            bucket: "auth:oauth-intent:global",
            key: "global",
            limit: 1_000,
            windowMs: 60_000,
        }),
    ]);
    const blocked = [clientLimit, globalLimit].find((result) => !result.allowed);
    if (blocked) return createRateLimitResponse(blocked);

    let intent: z.infer<typeof bodySchema>;
    try {
        const json = await req.json();
        intent = bodySchema.parse(json);
    } catch {
        return createAppErrorResponse("INVALID_PAYLOAD", "Invalid signup or login intent", 400);
    }

    const value = encodeOAuthRoleIntent(intent.role, secret, intent.mode);
    const res = NextResponse.json({ ok: true });
    const secure = process.env.NODE_ENV === "production";
    res.cookies.set(OAUTH_ROLE_INTENT_COOKIE, value, {
        httpOnly: true,
        secure,
        sameSite: "lax",
        path: "/",
        maxAge: 600,
    });
    return res;
}
