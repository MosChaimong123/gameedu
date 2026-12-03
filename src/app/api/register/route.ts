import { createAppErrorResponse } from "@/lib/api-error";
import { logAuditEvent } from "@/lib/security/audit-log";

export async function POST() {
  logAuditEvent({
    action: "auth.register.denied",
    category: "auth",
    status: "rejected",
    reason: "password_signup_retired",
    targetType: "register",
  });
  return createAppErrorResponse("REGISTRATION_DISABLED", "Create a new account with Google", 410);
}
