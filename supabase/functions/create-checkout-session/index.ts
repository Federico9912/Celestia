import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.21.0";

declare const Deno: any;

function getAllowedOrigins(): string[] {
  const raw = Deno.env.get("ALLOWED_ORIGINS") ?? "";
  const fromEnv = raw
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean);

  const fallbacks = ["http://localhost:5173"];
  const siteUrl = Deno.env.get("SITE_URL")?.trim();
  if (siteUrl) fallbacks.push(siteUrl);

  return Array.from(new Set([...fromEnv, ...fallbacks]));
}

function getAllowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  const allowlist = getAllowedOrigins();
  return allowlist.includes(origin) ? origin : null;
}

function corsHeaders(origin: string | null) {
  const allowed = getAllowedOrigin(origin);
  if (!allowed) return { Vary: "Origin" };

  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(status: number, body: unknown, origin: string | null) {
  const headers = corsHeaders(origin);

  if (!("Access-Control-Allow-Origin" in headers) && status < 400) {
    status = 403;
    body = { error: "Origin not allowed" };
  }

  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  const origin = req.headers.get("origin");
  const allowedOrigin = getAllowedOrigin(origin);

  // Preflight
  if (req.method === "OPTIONS") {
    if (!allowedOrigin) return new Response(null, { status: 403, headers: corsHeaders(origin) });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (!allowedOrigin) return json(403, { error: "Origin not allowed" }, origin);
  if (req.method !== "POST") return json(405, { error: "Method not allowed" }, origin);

  try {
    // ✅ 1) Auth header subito
    const authHeader = req.headers.get("authorization");
    if (!authHeader) return json(401, { error: "Missing Authorization header" }, origin);

    // ✅ 2) Supabase env e client
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRole) {
      return json(500, { error: "Server misconfigured (Supabase env)" }, origin);
    }

    const supabase = createClient(supabaseUrl, serviceRole, {
      global: { headers: { Authorization: authHeader } },
    });

    // ✅ 3) Verifica JWT PRIMA di leggere il body
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) return json(401, { error: "Invalid JWT" }, origin);

    // ✅ 4) Ora sì: parse body + plan validation
    const { plan } = await req.json().catch(() => ({ plan: null }));
    if (!plan || !["monthly", "annual"].includes(plan)) {
      return json(400, { error: "plan must be 'monthly' or 'annual'" }, origin);
    }

    const priceId =
      plan === "monthly"
        ? Deno.env.get("STRIPE_PRICE_MONTHLY")
        : Deno.env.get("STRIPE_PRICE_ANNUAL");

    if (!priceId) return json(500, { error: "Missing STRIPE_PRICE_* secret" }, origin);

    const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeSecret) return json(500, { error: "Missing STRIPE_SECRET_KEY" }, origin);

    const stripe = new Stripe(stripeSecret, {
      apiVersion: "2023-10-16",
      httpClient: Stripe.createFetchHttpClient(),
    });

    // Fetch profile
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("stripe_customer_id, email")
      .eq("id", user.id)
      .single();

    if (profileError) return json(500, { error: "Failed to fetch profile" }, origin);

    let customerId = profile?.stripe_customer_id ?? null;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: profile?.email ?? user.email ?? undefined,
        metadata: { supabase_user_id: user.id },
      });

      customerId = customer.id;

      // salva customer id in modo server-managed
      const { error: updErr } = await supabase.rpc("set_stripe_customer_id", {
        p_user_id: user.id,
        p_stripe_customer_id: customerId,
      });

      if (updErr) {
        return json(
          500,
          { error: "Failed to save stripe_customer_id", details: updErr.message },
          origin
        );
      }
    }

    // SAFE redirect base URL
    // Nota: APP_URL deve essere un origin (https://dominio) senza trailing path
    const appUrl = Deno.env.get("APP_URL")?.trim() || allowedOrigin;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      allow_promotion_codes: true,

      client_reference_id: user.id,
      metadata: {
        supabase_user_id: user.id,
        plan,
      },

      success_url: `${appUrl}/?checkout=success`,
      cancel_url: `${appUrl}/?checkout=cancelled`,
    });

    return json(200, { url: session.url }, origin);
  } catch (e: any) {
    console.error("create-checkout-session error:", e);
    return json(500, { error: e?.message ?? "Internal error" }, origin);
  }
});