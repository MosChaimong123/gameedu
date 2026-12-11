import { describe, expect, it, vi } from "vitest";

const mockRedirect = vi.fn();

vi.mock("next/navigation", () => ({
    redirect: mockRedirect,
}));

describe("auth error page", () => {
    it("redirects Configuration to friendly login error", async () => {
        mockRedirect.mockClear();
        const { default: AuthErrorPage } = await import("@/app/auth/error/page");
        await AuthErrorPage({ searchParams: Promise.resolve({ error: "Configuration" }) });
        expect(mockRedirect).toHaveBeenCalledWith("/login?error=oauth_not_configured");
    });

    it.each([
        ["AccessDenied", "/login?error=oauth_access_denied"],
        ["CallbackRouteError", "/login?error=oauth_callback_failed"],
    ])("redirects %s to a retryable login error", async (error, path) => {
        mockRedirect.mockClear();
        const { default: AuthErrorPage } = await import("@/app/auth/error/page");
        await AuthErrorPage({ searchParams: Promise.resolve({ error }) });
        expect(mockRedirect).toHaveBeenCalledWith(path);
    });
});
