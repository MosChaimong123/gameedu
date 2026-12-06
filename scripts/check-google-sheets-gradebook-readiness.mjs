import "./load-env-for-cli.mjs";

const modeArg = process.argv.find((value) => value.startsWith("--mode="));
const mode = modeArg?.slice("--mode=".length) || "dark";
const classroomArg = process.argv.find((value) => value.startsWith("--classroom-id="));
const classroomId = classroomArg?.slice("--classroom-id=".length).trim() || null;
if (!new Set(["dark", "pilot"]).has(mode)) {
  console.error("Usage: node scripts/check-google-sheets-gradebook-readiness.mjs --mode=dark|pilot [--classroom-id=<ObjectId>]");
  process.exit(2);
}

function databaseTarget(value) {
  if (!value) return { host: null, database: null, local: false };
  try {
    const parsed = new URL(value.replace(/^mongodb(\+srv)?:\/\//i, "http://"));
    return {
      host: parsed.hostname,
      database: parsed.pathname.replace(/^\//, "") || null,
      local: /^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname),
    };
  } catch {
    return { host: "unparseable", database: null, local: false };
  }
}

const issues = [];
const warnings = [];
const enabled = process.env.GOOGLE_SHEETS_GRADEBOOK_ENABLED === "true";
const pilotIds = [...new Set(
  (process.env.GOOGLE_SHEETS_PILOT_CLASSROOM_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
)];
const target = databaseTarget(process.env.DATABASE_URL);
const hasAny = (...names) => names.some((name) => Boolean(process.env[name]?.trim()));

if (!process.env.DATABASE_URL?.trim()) issues.push("DATABASE_URL:missing");
if (target.host === "unparseable") issues.push("DATABASE_URL:invalid");

if (mode === "dark") {
  if (enabled) issues.push("GOOGLE_SHEETS_GRADEBOOK_ENABLED:must_be_false_for_dark_deploy");
  if (pilotIds.length > 0) issues.push("GOOGLE_SHEETS_PILOT_CLASSROOM_IDS:must_be_empty_for_dark_deploy");
  if (target.local) warnings.push("DATABASE_URL:local_target_dark_preflight_only");
} else {
  if (!enabled) issues.push("GOOGLE_SHEETS_GRADEBOOK_ENABLED:must_be_true_for_pilot");
  if (target.local) issues.push("DATABASE_URL:pilot_cannot_use_localhost");
  if (pilotIds.length === 0) issues.push("GOOGLE_SHEETS_PILOT_CLASSROOM_IDS:missing");
  if (pilotIds.includes("*")) issues.push("GOOGLE_SHEETS_PILOT_CLASSROOM_IDS:wildcard_not_allowed_for_pilot");
  if (pilotIds.some((value) => !/^[a-f\d]{24}$/i.test(value))) {
    issues.push("GOOGLE_SHEETS_PILOT_CLASSROOM_IDS:invalid_object_id");
  }
  if (classroomId && !/^[a-f\d]{24}$/i.test(classroomId)) {
    issues.push("GOOGLE_SHEETS_CLASSROOM_ID:invalid_object_id");
  } else if (classroomId && !pilotIds.includes("*") && !pilotIds.includes(classroomId)) {
    issues.push("GOOGLE_SHEETS_CLASSROOM_ID:not_in_pilot_allowlist");
  }

  if (!hasAny("GOOGLE_SHEETS_CLIENT_ID", "GOOGLE_CLIENT_ID", "AUTH_GOOGLE_ID")) {
    issues.push("GOOGLE_OAUTH_CLIENT_ID:missing (GOOGLE_SHEETS_CLIENT_ID, GOOGLE_CLIENT_ID, or AUTH_GOOGLE_ID)");
  }
  if (!hasAny("GOOGLE_SHEETS_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET", "AUTH_GOOGLE_SECRET")) {
    issues.push("GOOGLE_OAUTH_CLIENT_SECRET:missing (GOOGLE_SHEETS_CLIENT_SECRET, GOOGLE_CLIENT_SECRET, or AUTH_GOOGLE_SECRET)");
  }
  if (!hasAny("AUTH_SECRET", "NEXTAUTH_SECRET")) {
    issues.push("AUTH_SECRET:missing (AUTH_SECRET or NEXTAUTH_SECRET)");
  }
  if (!hasAny("NEXT_PUBLIC_APP_URL", "NEXTAUTH_URL")) {
    issues.push("GOOGLE_SHEETS_APP_URL:missing (NEXT_PUBLIC_APP_URL or NEXTAUTH_URL)");
  }
  if (!process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET?.trim()) {
    issues.push("GOOGLE_SHEETS_MAINTENANCE_SECRET:missing");
  }
  const authSecret = process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  const maintenanceSecret = process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET?.trim();
  if (authSecret && authSecret.length < 32) issues.push("AUTH_SECRET:too_short");
  if (maintenanceSecret && maintenanceSecret.length < 32) {
    issues.push("GOOGLE_SHEETS_MAINTENANCE_SECRET:too_short");
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
        issues.push("NEXT_PUBLIC_APP_URL:unsafe_url");
      }
    } catch {
      issues.push("NEXT_PUBLIC_APP_URL:invalid_url");
    }
  }
}

const result = {
  ready: issues.length === 0,
  mode,
  issueCodes: issues,
  warningCodes: warnings,
  database: target,
  rollout: {
    enabled,
    pilotClassroomCount: pilotIds.length,
    wildcard: pilotIds.includes("*"),
    classroomAllowed: classroomId
      ? enabled && (pilotIds.includes("*") || pilotIds.includes(classroomId))
      : null,
  },
};

console.log(JSON.stringify(result, null, 2));
if (issues.length > 0) process.exitCode = 1;
