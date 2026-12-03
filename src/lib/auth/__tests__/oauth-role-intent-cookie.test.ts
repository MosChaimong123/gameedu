import { describe, expect, it } from "vitest";
import { decodeOAuthRoleIntent, encodeOAuthRoleIntent } from "@/lib/auth/oauth-role-intent-cookie";

describe("OAuth role intent", () => {
  it("preserves the signed signup or login mode", () => {
    const signup = encodeOAuthRoleIntent("TEACHER", "test-secret", "signup");
    const login = encodeOAuthRoleIntent("STUDENT", "test-secret", "login");
    expect(decodeOAuthRoleIntent(signup, "test-secret")).toMatchObject({ role: "TEACHER", mode: "signup" });
    expect(decodeOAuthRoleIntent(login, "test-secret")).toMatchObject({ role: "STUDENT", mode: "login" });
    expect(decodeOAuthRoleIntent(signup, "wrong-secret")).toBeNull();
  });
});
