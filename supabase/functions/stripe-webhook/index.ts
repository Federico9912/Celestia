// supabase/functions/stripe-webhook/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import Stripe from "https://esm.sh/stripe@14.21.0";

declare const Deno: any;

const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
if (!stripeSecret) throw new Error("Missing STRIPE_SECRET_KEY");

const stripe = new Stripe(stripeSecret, {
  apiVersion: "2023-10-16",
  httpClient: Stripe.createFetchHttpClient(),
});

function tierFromPrice(priceId: string | undefined | null): "monthly" | "annual" | null {
  const monthly = Deno.env.get("STRIPE_PRICE_MONTHLY");
  const annual = Deno.env.get("STRIPE_PRICE_ANNUAL");
  if (priceId && monthly && priceId === monthly) return "monthly";
  if (priceId && annual && priceId === annual) return "annual";
  return null; // non forzare "free" se il mapping non è configurato
}

function normalizeStatus(s: string | undefined | null) {
  return (s ?? "unknown").toLowerCase();
}

function isPremiumStatus(s: string) {
  return s === "active" || s === "trialing";
}

async function getSupabaseAdmin() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRole) throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  return createClient(supabaseUrl, serviceRole);
}

function isUniqueViolation(err: any): boolean {
  const code = err?.code ?? err?.details?.code;
  const msg = String(err?.message ?? err?.details ?? "");
  return code === "23505" || msg.toLowerCase().includes("duplicate key") || msg.toLowerCase().includes("unique");
}

async function markEventIdempotent(supabaseAdmin: any, eventId: string, eventType: string) {
  const { data: existing, error: selErr } = await supabaseAdmin
    .from("stripe_webhook_events")
    .select("id")
    .eq("id", eventId)
    .maybeSingle();

  if (selErr) throw selErr;
  if (existing?.id) return { duplicate: true };

  const { error: insErr } = await supabaseAdmin
    .from("stripe_webhook_events")
    .insert({ id: eventId, type: eventType });

  if (insErr) {
    if (isUniqueViolation(insErr)) return { duplicate: true };
    throw insErr;
  }

  return { duplicate: false };
}

async function resolveUserId(
  supabaseAdmin: any,
  userIdFromSession: string | null,
  stripeCustomerId: string | null
): Promise<string | null> {
  if (userIdFromSession) return userIdFromSession;
  if (!stripeCustomerId) return null;

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", stripeCustomerId)
    .maybeSingle();

  if (error) throw error;
  return data?.id ?? null;
}

/**
 * Apply entitlement through RPC (bypass server-managed trigger)
 */
async function applyEntitlement(params: {
  supabaseAdmin: any;
  userId: string;
  stripeCustomerId: string | null;
  subscriptionId: string | null;
  priceId: string | null;
  stripeStatus: string;
}) {
  const { supabaseAdmin, userId, stripeCustomerId, subscriptionId, priceId, stripeStatus } = params;

  const tier = tierFromPrice(priceId);
  const status = normalizeStatus(stripeStatus);

  // Se premium ma priceId non matcha, fallback a premium "safe" (monthly)
  const finalTier = isPremiumStatus(status) ? (tier ?? "monthly") : "free";

  const { error } = await supabaseAdmin.rpc("apply_stripe_entitlement", {
    p_user_id: userId,
    p_stripe_customer_id: stripeCustomerId,
    p_subscription_id: subscriptionId,
    p_tier: finalTier,
    p_status: status,
  });

  if (error) throw error;
}

/**
 * CUSTOMER-CENTRIC RECONCILIATION (robust against duplicates & cancellations)
 *
 * - Lists ALL subscriptions for a Stripe customer
 * - If any subscription is active/trialing => premium
 * - Tier chosen by most-recent active/trialing subscription's price
 * - If none => free + expired
 */
function isActiveOrTrialing(sub: Stripe.Subscription) {
  return sub.status === "active" || sub.status === "trialing";
}

function pickPrimarySubscription(subs: Stripe.Subscription[]) {
  const live = subs.filter(isActiveOrTrialing);
  if (live.length === 0) return null;

  // Most recent "live" subscription wins
  live.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  return live[0];
}

async function reconcileCustomerEntitlement(params: {
  supabaseAdmin: any;
  stripeCustomerId: string;
  userIdHint?: string | null;
}) {
  const { supabaseAdmin, stripeCustomerId, userIdHint } = params;

  // 1) list all subs
  const list = await stripe.subscriptions.list({
    customer: stripeCustomerId,
    status: "all",
    limit: 100,
  });

  const subs = list.data ?? [];
  const primary = pickPrimarySubscription(subs);

  // 2) compute entitlement
  const finalStatus = primary ? normalizeStatus(primary.status) : "expired";
  const finalSubscriptionId = primary ? primary.id : null;
  const finalPriceId = primary ? primary.items.data[0]?.price?.id ?? null : null;

  // If primary is null => free
  const tier = primary ? tierFromPrice(finalPriceId) : null;
  const finalTier = primary ? (tier ?? "monthly") : "free";

  // 3) resolve userId robustly: prefer hint -> by customerId
  let userId: string | null = userIdHint ?? null;
  if (!userId) {
    userId = await resolveUserId(supabaseAdmin, null, stripeCustomerId);
  }

  if (!userId) {
    console.warn("reconcile: no user resolved for customer", { stripeCustomerId, finalTier, finalStatus });
    return;
  }

  // 4) apply via RPC
  const { error } = await supabaseAdmin.rpc("apply_stripe_entitlement", {
    p_user_id: userId,
    p_stripe_customer_id: stripeCustomerId,
    p_subscription_id: finalSubscriptionId,
    p_tier: isPremiumStatus(finalStatus) ? finalTier : "free",
    p_status: finalStatus,
  });

  if (error) throw error;

  console.log("reconcile: entitlement applied", {
    userId,
    stripeCustomerId,
    subscriptionId: finalSubscriptionId,
    priceId: finalPriceId,
    tier: isPremiumStatus(finalStatus) ? finalTier : "free",
    status: finalStatus,
  });
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

    const signature = req.headers.get("stripe-signature");
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

    if (!signature) return new Response("Missing stripe-signature", { status: 400 });
    if (!webhookSecret) return new Response("Missing STRIPE_WEBHOOK_SECRET", { status: 500 });

    const body = await req.text();

    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    } catch (e: any) {
      console.error("Invalid signature:", e?.message);
      return new Response(JSON.stringify({ error: `Invalid signature: ${e?.message ?? "unknown"}` }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    console.log("stripe-webhook received", { id: event.id, type: event.type });

    const supabaseAdmin = await getSupabaseAdmin();

    // Idempotency
    const idem = await markEventIdempotent(supabaseAdmin, event.id, event.type);
    if (idem.duplicate) {
      console.log("stripe-webhook duplicate event", { id: event.id, type: event.type });
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;

        console.log("checkout.session.completed", {
          mode: session.mode,
          customer: session.customer,
          client_reference_id: session.client_reference_id,
          meta_user: session.metadata?.supabase_user_id,
          subscription: session.subscription,
        });

        if (session.mode !== "subscription") break;

        const subscriptionId = (session.subscription as string | null) ?? null;
        const stripeCustomerId = (session.customer as string | null) ?? null;

        const userIdFromSession =
          (session.client_reference_id as string | null) ??
          ((session.metadata?.supabase_user_id as string | null) ?? null);

        if (!stripeCustomerId) {
          console.error("checkout.session.completed missing customer", { userIdFromSession, subscriptionId });
          break;
        }

        // Optional: apply direct entitlement from this subscription (fast path)
        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          const priceId = subscription.items.data[0]?.price?.id ?? null;

          const userId = await resolveUserId(supabaseAdmin, userIdFromSession, stripeCustomerId);
          if (userId) {
            await applyEntitlement({
              supabaseAdmin,
              userId,
              stripeCustomerId,
              subscriptionId: subscription.id,
              priceId,
              stripeStatus: subscription.status,
            });
            console.log("Entitlement applied (fast path)", { userId, tier: tierFromPrice(priceId), status: subscription.status });
          }
        }

        // Robust path: reconcile from customer subscriptions (handles duplicates properly)
        await reconcileCustomerEntitlement({
          supabaseAdmin,
          stripeCustomerId,
          userIdHint: userIdFromSession,
        });

        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const stripeCustomerId = (subscription.customer as string | null) ?? null;

        console.log("subscription event", {
          type: event.type,
          subscriptionId: subscription.id,
          stripeCustomerId,
          status: subscription.status,
        });

        if (!stripeCustomerId) break;

        // Always reconcile by customer, not by subscription_id
        await reconcileCustomerEntitlement({
          supabaseAdmin,
          stripeCustomerId,
          userIdHint: null,
        });

        break;
      }

      case "invoice.payment_succeeded":
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const stripeCustomerId = (invoice.customer as string | null) ?? null;

        console.log("invoice event", {
          type: event.type,
          stripeCustomerId,
          subscriptionId: invoice.subscription ?? null,
        });

        if (!stripeCustomerId) break;

        // Reconcile by customer (invoice may not carry subscription reliably)
        await reconcileCustomerEntitlement({
          supabaseAdmin,
          stripeCustomerId,
          userIdHint: null,
        });

        break;
      }

      default:
        console.log("Unhandled event type", event.type);
        break;
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("stripe-webhook fatal error:", e);
    return new Response(JSON.stringify({ error: e?.message ?? "Webhook error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});