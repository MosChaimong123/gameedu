# LINE Production Release Checklist

Use this checklist before deploying or verifying the Nong Gring LINE assistant on production.

Release order: isolated staging → real LINE/device QA → production canary → monitor → widen rollout. Do not use Production as the staging environment.

## 1. Required Environment Variables

Set these in Render for the production web service:

- `LINE_CHANNEL_SECRET`
- `LINE_CHANNEL_ACCESS_TOKEN`
- `LINE_CLASSROOM_BINDING_SECRET`
- `LINE_REMINDER_CRON_SECRET`
- `LINE_WEBHOOK_INBOX_SECRET`
- `NEXT_PUBLIC_APP_URL=https://www.teachplayedu.com`

Optional:

- `LINE_BOT_ENABLED=false` to disable the LINE webhook without removing secrets
- `GEMINI_API_KEY` for AI preliminary grading on LINE text submissions
- `LINE_PILOT_CLASSROOM_IDS` as a comma-separated classroom allowlist during rollout

Notes:

- `LINE_CLASSROOM_BINDING_SECRET` should be a long random secret.
- `LINE_REMINDER_CRON_SECRET` must be a dedicated secret and never falls back to `ADMIN_SECRET`.
- `LINE_WEBHOOK_INBOX_SECRET` must be a separate secret of at least 32 characters.
- The LINE OA URL has a built-in default. Set `NEXT_PUBLIC_LINE_BOT_URL` (preferred) or `LINE_BOT_CHAT_URL` only when overriding it; verify the URL in the runtime health view.
- Keep `LINE_GROUP_MUTATIONS_ENABLED=false` until real LINE provider and device QA pass.
- Keep a separate LINE test OA/channel and test classroom for staging; never reuse Production LINE credentials or classroom data for staging.
- Before enabling group mutations, set `LINE_PILOT_CLASSROOM_IDS` to the exact pilot classroom IDs. The readiness checker rejects enabled group mutations without a pilot allowlist.
- `render.yaml` currently describes the main `gamedu-app` service; confirm a separate staging service and database exist in Render before claiming staging is ready.

Production confirmation shortcut:

- Open `/admin/line-health`
- Confirm these show as configured:
  - `LINE_CHANNEL_SECRET`
  - `LINE_CHANNEL_ACCESS_TOKEN`
  - `LINE_CLASSROOM_BINDING_SECRET`
  - `LINE_REMINDER_CRON_SECRET`
  - `LINE_WEBHOOK_INBOX_SECRET`
  - `NEXT_PUBLIC_APP_URL`
  - LINE OA chat URL (`configured` via environment override or built-in default)
- Confirm `GEMINI_API_KEY` only if AI preliminary grading is expected in production

## 2. LINE Developers Settings

Messaging API webhook:

```text
https://www.teachplayedu.com/api/webhooks/line
```

Required settings:

- Use webhook: enabled
- Webhook URL: verified
- Allow bot to join group chats: enabled in LINE Official Account Manager
- Auto-response messages: disabled if they conflict with webhook replies
- Greeting message: optional, but keep it short

## 3. Render Cron / External Scheduler

Auto reminders are sent by:

```text
POST https://www.teachplayedu.com/api/jobs/line-reminders
Authorization: Bearer <LINE_REMINDER_CRON_SECRET>
```

Recommended schedule:

- Run every 30-60 minutes during teacher-visible hours
- Keep cron in Asia/Bangkok mental model, but route logic uses Bangkok calendar days
- Avoid running more frequently than needed because each run scans bound LINE classrooms
- Weekly summary runs on Bangkok Mondays when the classroom has `weeklySummary` enabled
- Delivery history stores `sent`, `pending`, or `failed` status plus a short error message when LINE push fails

Expected success response:

```json
{
  "success": true,
  "scannedGroups": 1,
  "candidateCount": 1,
  "sentCount": 1,
  "skippedDuplicateCount": 0,
  "failedCount": 0
}
```

## 4. Automated QA Commands

Run before a LINE-only deploy:

```powershell
npm.cmd run check:line
npm.cmd run check:line-rollout -- --strict
```

Run rollout readiness against the target environment's runtime configuration. The checker prints issue codes and boolean rollout state only; it never prints secret values. A local `.env` result is not evidence that Render staging or Production is configured.

If the change touches pricing or plan gates, also run:

```powershell
npm.cmd run check:billing-plan
```

## 5. Manual QA: One Classroom

Use one real teacher, one classroom, and two students.

- [ ] Teacher opens classroom page
- [ ] Teacher opens LINE binding dialog
- [ ] Bot is invited to the classroom LINE group
- [ ] Teacher sends the bind command in the group
- [ ] Classroom page updates to connected while the dialog is open
- [ ] Student logs into web
- [ ] Student clicks `เชื่อม LINE`
- [ ] Student copies `เชื่อม <code>`
- [ ] Student sends the command in private LINE chat with bot
- [ ] Student dialog updates to connected
- [ ] Teacher sees that student as connected
- [ ] Teacher clicks `Send LINE` for one assignment
- [ ] LINE group receives reminder
- [ ] Student types `งานของฉัน` in private chat
- [ ] Bot replies with only that student's work
- [ ] Teacher clicks classroom-level missing-work reminder
- [ ] Group receives aggregate reminder without leaking private score data
- [ ] Export downloads successfully
- [ ] Teacher resets the student's LINE link
- [ ] Student can relink with a new code

Staging-only failure and abuse cases:

- [ ] Missing and invalid webhook signatures are rejected; a provider redelivery does not repeat the side effect
- [ ] Bot join/leave and teacher bind/unbind events affect only the intended staging classroom
- [ ] Direct and group events follow the expected role and classroom authorization paths
- [ ] LINE rate limits/provider failures are recorded and retries do not duplicate messages
- [ ] Reminder scheduler calls the correct staging origin with its dedicated cron secret; verify one successful run and one disabled run
- [ ] Assignment review through LINE and teacher feedback are visible only to the linked student and authorized teacher

## 6. Deploy Scope Check

Before staging:

```powershell
git status --short
```

For a LINE-only deploy, include only:

- `src/lib/line-bot/**`
- `prisma/schema.prisma`
- `server.ts`
- `src/app/api/webhooks/line/**`
- `src/app/api/jobs/line-reminders/**`
- `src/app/api/admin/ops/line-events/**`
- `src/app/api/classrooms/[id]/**/line-*`
- `src/app/api/student/[code]/line-link/**`
- `src/components/admin/admin-line-health-client.tsx`
- `src/components/classroom/classroom-line-assignment-panel.tsx`
- `src/components/student/student-line-link-dialog.tsx`
- LINE tests
- LINE docs

Avoid including unrelated Negamon, generated files, local debug files, or experimental scripts.

Current repo-safe note:

- If `git diff --cached --name-only` is empty, no deploy scope has been staged yet.
- Stage LINE files explicitly instead of using broad `git add .`.

## 7. Rollback Notes

If production LINE fails:

1. Release owner records incident time, current deploy, affected LINE features and the rollback decision.
2. In Render, set `LINE_GROUP_MUTATIONS_ENABLED=false`, `LINE_REMINDER_DELIVERY_ENABLED=false`, and `LINE_DIRECT_SUBMISSIONS_ENABLED=false` to stop feature side effects. If webhook processing itself is unsafe, also set `LINE_WEBHOOK_ACCEPTING_ENABLED=false` or `LINE_BOT_ENABLED=false`.
3. Restart/redeploy the web service and verify `/admin/line-health` is degraded/paused as expected; do not paste secret values into incident notes.
4. If a code regression remains, roll back to the last known-good deploy after checking its schema compatibility. Do not roll back database changes blindly.
5. Confirm the normal classroom web app remains usable, then document owner, impact window, recovery condition and follow-up before re-enabling flags.

Rollback owner (fill before production release): ____________________
Release approver: ____________________
Staging evidence / deploy reference: ____________________
Production canary classroom: ____________________

## 8. Production canary and monitoring

- [ ] Readiness has no issue codes in the Production runtime, reviewed by an authorized operator
- [ ] Production release includes only the approved LINE diff and has a known-good deploy to return to
- [ ] Group mutations remain disabled unless the pilot allowlist and real staging QA are approved
- [ ] Verify webhook received/worker success, failed deliveries, retry queue and cron last-success in `/admin/line-health`
- [ ] Start with one explicitly approved classroom; observe at least one reminder cycle and one student submission/review cycle before widening
- [ ] Record the release owner, approver, start time, observation window and rollback decision
