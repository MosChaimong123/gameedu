# Deploy GameEdu on Render

This app is a **single Web Service** (Node): Next.js UI plus a custom `server.ts` that attaches Socket.io on the same HTTP port. Use the Blueprint file at the repo root: `render.yaml`.

## 1. Prerequisites

- GitHub repo connected to Render (this project: `MosChaimong123/gameedu`).
- **MongoDB** cluster (e.g. MongoDB Atlas) and a connection string compatible with Prisma (`DATABASE_URL`).
- Blueprint `preDeployCommand` runs `npx prisma db push` before each release. If a deploy fails at that step, open **Render Shell** and run `npx prisma db push` manually, then redeploy.
- Optional after first boot: **Render Shell** → `npm run db:seed`

## 2. Create the Blueprint

Open: [New Blueprint (this repo)](https://dashboard.render.com/blueprint/new?repo=https://github.com/MosChaimong123/gameedu)

- Branch: `main`
- Blueprint path: `render.yaml`
- Fill every secret the UI lists (see table below).

## 3. Environment variables

| Variable | Required | Notes |
|----------|----------|--------|
| `DATABASE_URL` | Yes | MongoDB URI for Prisma |
| `AUTH_SECRET` | Yes | Long random string (JWT/session) |
| `NEXTAUTH_SECRET` | Yes | Can match `AUTH_SECRET` |
| `NEXTAUTH_URL` | Yes | `https://<your-service>.onrender.com` (no trailing slash) |
| `NEXT_PUBLIC_APP_URL` | Yes | Same public HTTPS URL as above |
| `NEXT_PUBLIC_SOCKET_URL` | Yes | Same origin as the app (Socket.io on same host) |
| `SOCKET_IO_CORS_ORIGIN` | Recommended | Same URL, or comma-separated origins if you add more frontends |
| `ADMIN_SECRET` | Yes | Required to register the first admin user |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Google sign-in credentials |
| `GOOGLE_SHEETS_CLIENT_ID` / `GOOGLE_SHEETS_CLIENT_SECRET` | Required for Sheets OAuth | Dedicated Google OAuth client for Sheets; keep separate from Google sign-in. Legacy shared credentials remain fallback during migration. |
| `GOOGLE_SHEETS_MAINTENANCE_SECRET` | Required for Sheets import | Dedicated random secret used only by the expired import-draft maintenance cron |
| `GOOGLE_SHEETS_GRADEBOOK_ENABLED` | Required for Sheets pilot | Keep `false` for dark deploy; set `true` only after schema and OAuth QA pass |
| `GOOGLE_SHEETS_PILOT_CLASSROOM_IDS` | Required for Sheets pilot | Comma-separated exact Classroom ObjectIds; empty means no classroom, `*` means global rollout |
| `GEMINI_API_KEY` | Optional | AI question generation; leave unset if unused |

Render injects `PORT`; the server listens on `0.0.0.0` in production. `AUTH_TRUST_HOST` is set in `render.yaml` for Auth.js behind Render’s proxy.

## 4. Google OAuth (optional)

In Google Cloud Console, add **Authorized redirect URI**:

`https://<your-service>.onrender.com/api/auth/callback/google`

For the teacher Google Sheets gradebook connection, enable **Google Sheets API**
and **Google Drive API**, then add only the redirect URIs for environments served by this OAuth client:

- Staging: `https://teach-play-edu-line-staging.onrender.com/api/integrations/google-sheets/callback`
- Production: `https://teachplayedu.com/api/integrations/google-sheets/callback`

Local development, if needed, uses `http://localhost:3000/api/integrations/google-sheets/callback`.
Google sign-in uses a different callback: `<app-origin>/api/auth/callback/google`; replace `<app-origin>` with the origin of the matching environment.

The gradebook grant is stored separately from the Google sign-in account. Revoking
Sheets access does not unlink the teacher's Google login.

The Sheets gradebook is fail-closed. Both `GOOGLE_SHEETS_GRADEBOOK_ENABLED=true`
and an exact classroom id in `GOOGLE_SHEETS_PILOT_CLASSROOM_IDS` are required for
the UI, APIs, and OAuth callback. Keep the allowlist empty for a dark deploy. Do
not use `*` until the pilot checklist has passed.

The classroom connection status distinguishes a globally disabled feature, a classroom outside the pilot allowlist, and missing OAuth configuration. The status endpoint requires an authenticated teacher who owns the classroom; write/connect routes remain closed unless rollout and OAuth configuration both permit them.

The `gamedu-google-sheets-draft-maintenance` cron in `render.yaml` calls
`POST /api/jobs/google-sheets-import-drafts` hourly at minute 15. Configure the
same `GOOGLE_SHEETS_MAINTENANCE_SECRET` on both the web service and cron service.
The job only changes expired `DRAFT` records to `STALE`; it does not delete score
history or Google files.

## 5. Health check

Render uses **`healthCheckPath: /api/ready`** in `render.yaml` (readiness: env + DB). **`/api/health`** is a lighter liveness probe for monitoring; do not point the Render service health check at `/api/health` unless you change `render.yaml` to match.

## 6. Optional app env (set in Dashboard if needed)

- `QUIZ_REVIEW_MODE` — global quiz review default (`end_only` / `never`); see `src/lib/quiz-review-policy.ts`.
