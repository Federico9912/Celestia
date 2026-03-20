import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.21.0";

declare const Deno: any;

function getAllowedOrigins(): string[] {
  // Comma-separated list. Example:
  // ALLOWED_ORIGINS="https://celestia.app,https://staging.celestia.app,http://localhost:5173"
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
  if (!allowed) return { "Vary": "Origin" };

  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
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

  if (req.method === "OPTIONS") {
    if (!allowedOrigin) {
      return new Response(null, { status: 403, headers: corsHeaders(origin) });
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (!allowedOrigin) return json(403, { error: "Origin not allowed" }, origin);

  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, origin);
  }

  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader) return json(401, { error: "Missing Authorization header" }, origin);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRole) {
      return json(500, { error: "Server misconfigured (Supabase env)" }, origin);
    }

    const supabase = createClient(supabaseUrl, serviceRole, {
      global: { headers: { Authorization: authHeader } },
    });

    // Validate JWT inside function
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) return json(401, { error: "Invalid JWT" }, origin);

    const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeSecret) return json(500, { error: "Missing STRIPE_SECRET_KEY" }, origin);

    const stripe = new Stripe(stripeSecret, {
      apiVersion: "2023-10-16",
      httpClient: Stripe.createFetchHttpClient(),
    });

    // Fetch stripe customer id
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", user.id)
      .single();

    if (profileError) return json(500, { error: "Failed to fetch profile" }, origin);
    if (!profile?.stripe_customer_id) {
      return json(400, { error: "No stripe_customer_id found for this user" }, origin);
    }

    const appUrl = Deno.env.get("APP_URL")?.trim() || allowedOrigin;

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${appUrl}/?portal=return`,
    });

    return json(200, { url: portalSession.url }, origin);
  } catch (e: any) {
    console.error("create-portal-session error:", e);
    return json(500, { error: e?.message ?? "Internal error" }, origin);
  }
});