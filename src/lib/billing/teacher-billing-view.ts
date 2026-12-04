import "server-only";

import { getStripeClient, getStripeSecretKey } from "@/lib/billing/stripe";
import { STRIPE_CHECKOUT_KIND_PROMPTPAY_PASS, parsePlusIntervalFromMetadata } from "@/lib/billing/stripe-promptpay-pass";

export type TeacherBillingView = {
  interval: "month" | "year" | null;
  mode: "subscription" | "one_time" | "manual_or_unknown";
};

/** Display-only source check. Never infer billing cadence from a plan expiry date. */
export async function getTeacherBillingView(customerId: string | null, plan: string | null, billingProvider?: string | null): Promise<TeacherBillingView> {
  const unknown: TeacherBillingView = { interval: null, mode: "manual_or_unknown" };
  if (!customerId || (billingProvider && billingProvider !== "stripe") || (plan !== "PLUS" && plan !== "PRO") || !getStripeSecretKey()) return unknown;
  try {
    const stripe = getStripeClient();
    const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10 });
    const subscription = subscriptions.data.find((item) => ["active", "trialing", "past_due"].includes(item.status));
    const recurring = subscription?.items.data[0]?.price.recurring;
    if (recurring?.interval === "month" || recurring?.interval === "year") {
      return { interval: recurring.interval, mode: "subscription" };
    }
    if (plan !== "PLUS") return unknown;
    const sessions = await stripe.checkout.sessions.list({ customer: customerId, limit: 25 });
    const pass = sessions.data.find((item) => item.metadata?.checkoutKind === STRIPE_CHECKOUT_KIND_PROMPTPAY_PASS && item.payment_status === "paid" && item.created * 1000 >= Date.now() - 35 * 24 * 60 * 60 * 1000);
    const interval = parsePlusIntervalFromMetadata(pass?.metadata?.plusInterval);
    return interval ? { interval, mode: "one_time" } : unknown;
  } catch {
    return unknown;
  }
}
