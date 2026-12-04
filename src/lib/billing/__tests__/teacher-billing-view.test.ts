import { beforeEach, describe, expect, it, vi } from "vitest";

const subscriptionsList = vi.fn();
const sessionsList = vi.fn();
const getStripeSecretKey = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/billing/stripe", () => ({
  getStripeSecretKey,
  getStripeClient: () => ({ subscriptions: { list: subscriptionsList }, checkout: { sessions: { list: sessionsList } } }),
}));

describe("teacher billing view", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getStripeSecretKey.mockReturnValue("configured");
    subscriptionsList.mockResolvedValue({ data: [] });
    sessionsList.mockResolvedValue({ data: [] });
  });

  it("reads monthly recurring subscriptions from Stripe", async () => {
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", items: { data: [{ price: { recurring: { interval: "month" } } }] } }] });
    const { getTeacherBillingView } = await import("@/lib/billing/teacher-billing-view");
    expect(await getTeacherBillingView("cus_1", "PLUS")).toEqual({ interval: "month", mode: "subscription" });
    expect(sessionsList).not.toHaveBeenCalled();
  });

  it("distinguishes a recent one-time monthly pass", async () => {
    sessionsList.mockResolvedValue({ data: [{ payment_status: "paid", created: Math.floor(Date.now() / 1000), metadata: { checkoutKind: "promptpay_pass", plusInterval: "month" } }] });
    const { getTeacherBillingView } = await import("@/lib/billing/teacher-billing-view");
    expect(await getTeacherBillingView("cus_2", "PLUS")).toEqual({ interval: "month", mode: "one_time" });
  });

  it("does not infer a billing interval for a manual grant or unavailable provider", async () => {
    const { getTeacherBillingView } = await import("@/lib/billing/teacher-billing-view");
    expect(await getTeacherBillingView(null, "PLUS")).toEqual({ interval: null, mode: "manual_or_unknown" });
    expect(await getTeacherBillingView("cus_3", "FREE")).toEqual({ interval: null, mode: "manual_or_unknown" });
    expect(await getTeacherBillingView("cus_3", "PLUS", "omise")).toEqual({ interval: null, mode: "manual_or_unknown" });
    subscriptionsList.mockRejectedValue(new Error("provider unavailable"));
    expect(await getTeacherBillingView("cus_3", "PLUS")).toEqual({ interval: null, mode: "manual_or_unknown" });
  });
});
