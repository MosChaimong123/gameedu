import "./load-env-for-cli.mjs";

const modeArg = process.argv.find((value) => value.startsWith("--mode="));
const mode = modeArg?.slice("--mode=".length) || "dark";
if (!new Set(["dark", "pilot"]).has(mode)) {
  console.error("Usage: node scripts/check-google-sheets-gradebook-readiness.mjs --mode=dark|pilot");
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

  const required = [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "AUTH_SECRET",
    "NEXT_PUBLIC_APP_URL",
    "GOOGLE_SHEETS_MAINTENANCE_SECRET",
  ];
  for (const key of required) {
    if (!process.env[key]?.trim()) issues.push(`${key}:missing`);
  }
  const authSecret = process.env.AUTH_SECRET?.trim();
  const maintenanceSecret = process.env.GOOGLE_SHEETS_MAINTENANCE_SECRET?.trim();
  if (authSecret && authSecret.length < 32) issues.push("AUTH_SECRET:too_short");
  if (maintenanceSecret && maintenanceSecret.length < 32) {
    issues.push("GOOGLE_SHEETS_MAINTENANCE_SECRET:too_short");
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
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
  },
};

console.log(JSON.stringify(result, null, 2));
if (issues.length > 0) process.exitCode = 1;
