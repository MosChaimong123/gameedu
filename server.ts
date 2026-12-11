
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd()); // โหลด .env.local ก่อน import อื่นใดทั้งหมด

import { normalizePublicUrlEnvsInProcess } from "./src/lib/env";
normalizePublicUrlEnvsInProcess();

import * as Sentry from "@sentry/nextjs";
import { scrubSentryEvent } from "./src/lib/observability/sentry-pii";

// Initialize Sentry on the custom-server boot path. The SDK is a no-op without DSN.
if (process.env.SENTRY_DSN && !Sentry.getClient()) {
    const tracesSampleRate = (() => {
        const raw = process.env.SENTRY_TRACES_SAMPLE_RATE?.trim();
        if (!raw) return 0.05;
        const n = Number(raw);
        if (!Number.isFinite(n)) return 0.05;
        return Math.min(1, Math.max(0, n));
    })();
    Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment:
            process.env.SENTRY_ENVIRONMENT?.trim() ||
            process.env.NODE_ENV ||
            "production",
        release: process.env.SENTRY_RELEASE?.trim() || undefined,
        tracesSampleRate,
        sendDefaultPii: false,
        beforeSend: scrubSentryEvent,
    });
}

import { createServer } from "node:http";
import next from "next";
import { ensureOperationalIndexes } from "./src/lib/ops/mongo-admin";
import { resolveAuditLogSink, resolveRateLimitStore, validateServerEnv } from "./src/lib/env";
import { startLineReminderScheduler } from "./src/lib/line-bot/reminder-scheduler";
import { startLineWebhookScheduler } from "./src/lib/line-bot/webhook-scheduler";
import { getLineConfigurationReadiness, isLineBotEnabled } from "./src/lib/line-bot/config";

const dev = process.env.NODE_ENV !== "production";
const hostname = dev ? "localhost" : "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);
// Custom server ค่าเริ่มต้นจะใช้ Turbopack (TURBOPACK=auto) — บน Windows แคชเสียหายหรือบั๊ก Rust อาจ panic;
// บังคับ Webpack ใน dev เพื่อความเสถียร (ดู terminal: turbo-persistence static_sorted_file)
const app = next({ dev, hostname, port, webpack: true });
const handler = app.getRequestHandler();

app.prepare().then(async () => {
    const env = validateServerEnv();
    if (isLineBotEnabled()) {
        const lineReadiness = getLineConfigurationReadiness();
        if (!lineReadiness.ready) {
            console.error(
                `[startup] LINE configuration incomplete; missing=${lineReadiness.missing.join(",")}`
            );
        }
    }
    await ensureOperationalIndexes();

    const httpServer = createServer(handler);

    httpServer
        .once("error", (err) => {
            console.error(err);
            Sentry.captureException(err, {
                tags: { component: "http", scope: "listen" },
                level: "fatal",
            });
            process.exit(1);
        })
        .listen(port, () => {
            const appUrl = env.NEXT_PUBLIC_APP_URL ?? env.NEXTAUTH_URL ?? `http://${hostname}:${port}`;
            console.log(`> Ready on http://${hostname}:${port}`);
            console.log(
                `[startup] appUrl=${appUrl} rateLimitStore=${resolveRateLimitStore()} auditLogSink=${resolveAuditLogSink()}`
            );
            // Start the in-app LINE auto-reminder scheduler. No-op when the LINE
            // bot is disabled or when relying on an external cron (see
            // reminder-scheduler.ts for env gating).
            startLineReminderScheduler();
            startLineWebhookScheduler();
        });
});
